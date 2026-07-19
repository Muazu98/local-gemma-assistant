import { useState, useRef } from 'react';

function App() {
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState('');
  const [isTyping, setIsTyping] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [clinicalNote, setClinicalNote] = useState(null);

  const mediaRecorderRef = useRef(null);
  const audioChunksRef = useRef([]);

  const soapSchema = {
    type: "object",
    properties: {
      Translation: { type: "string" },
      OutputLanguage: { type: "string", enum: ["ha", "en"] },
      Subjective: { type: "string" },
      Objective: { type: "string" },
      Assessment: { type: "string" },
      Plan: { type: "string" }
    },
    required: ["Translation", "OutputLanguage", "Subjective", "Objective", "Assessment", "Plan"]
  };

  const playAudio = (text, languageCode) => {
    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel(); 
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = languageCode === 'ha' ? 'ha-NG' : 'en-NG'; 
      utterance.rate = 0.9; 
      window.speechSynthesis.speak(utterance);
    } else {
      console.warn("Text-to-speech is not supported on this browser.");
    }
  };

  const blobToBase64 = (blob) => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(reader.result.split(',')[1]);
      reader.onerror = reject;
      reader.readAsDataURL(blob);
    });
  };

  const startRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaRecorderRef.current = new MediaRecorder(stream);
      audioChunksRef.current = [];

      mediaRecorderRef.current.ondataavailable = (event) => {
        if (event.data.size > 0) audioChunksRef.current.push(event.data);
      };

      mediaRecorderRef.current.onstop = async () => {
        const audioBlob = new Blob(audioChunksRef.current, { type: 'audio/webm' });
        const base64Audio = await blobToBase64(audioBlob);
        stream.getTracks().forEach(track => track.stop());
        await handleSubmission(base64Audio, true);
      };

      mediaRecorderRef.current.start();
      setIsRecording(true);
    } catch (error) {
      console.error("Microphone access denied.", error);
      alert("Please allow microphone access.");
    }
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current && isRecording) {
      mediaRecorderRef.current.stop();
      setIsRecording(false);
    }
  };

  const handleSubmission = async (payload, isAudio = false) => {
    const userMessage = isAudio ? '🎤 [Audio Recording Sent]' : payload;
    const newMessages = [...messages, { role: 'user', content: userMessage }];
    
    setMessages(newMessages);
    if (!isAudio) setInput('');
    setIsTyping(true);

  const promptInstructions = `You are a strict clinical medical translator in a Northern Nigerian teaching hospital. 
    
    ROLE CONTEXT:
    - English input comes from the DOCTOR/CLINICAL STUDENT.
    - Hausa input comes from the PATIENT.
    
    EXTENSIVE CLINICAL HAUSA DICTIONARY (STRICTLY ENFORCED):
    
    General, Vitals & Infections:
    - Fever -> Zazzabi (NEVER use "zafi")
    - Malaria -> Zazzabin cizon sauro
    - Typhoid -> Zazzabin taifod
    - Jaundice / Yellow eyes -> Shawara
    - Weakness / Lethargy -> Rashin karfi / Jiki ya mutu
    - Dizziness -> Jiri
    - Sweating -> Gumi
    - Weight loss -> Ramar jiki
    - Swelling -> Kumburi
    - Blood -> Jini
    
    Paediatrics & Neurological:
    - Convulsion / Seizure -> Farfadiya / Jiki yana karkarwa
    - Poor feeding -> Baya shan nono / Baya cin abinci
    - Crying excessively -> Kuka ba kakkautawa
    - Loss of consciousness -> Suma
    - Paralysis -> Shanyewar jiki
    
    Respiratory & ENT:
    - Cough -> Tari
    - Difficulty breathing -> Numfashi da kyar / Matsalar numfashi
    - Fast breathing -> Numfashi da sauri
    - Chest pain -> Ciwon kirji
    - Runny nose / Catarrh -> Majina
    
    Gastrointestinal & Abdominal:
    - Stomach pain -> Ciwon ciki
    - Diarrhea -> Gudawa
    - Vomiting -> Amai
    - Constipation -> Taurin kashi
    - Blood in stool -> Kashi da jini
    - Urine -> Fitsari
    
    Pain, Trauma & Imaging:
    - Headache -> Ciwon kai
    - Body pain -> Ciwon jiki
    - Joint pain -> Ciwon gabobi
    - Back pain -> Ciwon baya
    - Fracture / Broken bone -> Karyewa
    - X-ray / Scan -> Hoto
    - Ultrasound -> Hoton ciki
    
    Common Clerking Context (Capture the meaning):
    - "How long has this been happening?" -> Tsawon kwana nawa kenan?
    - "Has he/she taken any medication?" -> An ba shi magani?
    - "Open your mouth" -> Bude baki
    - "Lie down" -> Kwanta
    
    TRANSLATION RULES:
    Translate for precise clinical meaning using the dictionary above.
    
    TASK: 
    ${isAudio ? "Listen to the audio." : `Analyze this text: "${payload}"`}
    
    OUTPUT REQUIREMENTS:
    1. "Translation": Put the direct translation here.
    2. "OutputLanguage": If your translation is in Hausa, write "ha". If English, write "en".
    3. SOAP Fields: ONLY extract information if the input is from the PATIENT (Hausa). If the input is from the DOCTOR (English), you MUST write "Pending evaluation" for all SOAP fields. Output STRICTLY as a JSON object.`;

    const requestBody = {
      model: 'gemma4:e2b',
      prompt: promptInstructions,
      format: soapSchema,
      stream: false,
    };

    if (isAudio) requestBody.audio = [payload];

    try {
      const response = await fetch('http://localhost:11434/api/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(requestBody),
      });

      const data = await response.json();
      const parsedNote = JSON.parse(data.response);
      
      setClinicalNote(parsedNote);
      
      // Store the language code in the message object for the play button
      setMessages([...newMessages, { 
        role: 'assistant', 
        content: parsedNote.Translation,
        languageCode: parsedNote.OutputLanguage 
      }]);

    } catch (error) {
      console.error("Inference failed.", error);
      setMessages([...newMessages, { role: 'assistant', content: 'Error: Could not process or format the clinical data.' }]);
    } finally {
      setIsTyping(false);
    }
  };

  const exportToTxt = () => {
    if (!clinicalNote) return;
    const timestamp = new Date().toLocaleString();
    const content = `CLINICAL SOAP NOTE\nGenerated: ${timestamp}\n\nSUBJECTIVE:\n${clinicalNote.Subjective}\n\nOBJECTIVE:\n${clinicalNote.Objective}\n\nASSESSMENT:\n${clinicalNote.Assessment}\n\nPLAN:\n${clinicalNote.Plan}\n\n---\nTranslated and structured securely via offline Gemma 4 E2B.`;
    const blob = new Blob([content], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `SOAP_Note_${Date.now()}.txt`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const exportToPdf = () => window.print();

  return (
    <div className="flex flex-col md:flex-row h-screen bg-gray-50 font-sans md:overflow-hidden overflow-y-auto">
      
      <div className="flex flex-col w-full md:w-1/2 min-h-[60vh] md:h-screen border-b md:border-b-0 md:border-r border-gray-200 print:hidden">
        <header className="bg-blue-700 text-white p-4 shadow-md">
          <h1 className="text-xl font-bold">Clinical Interpreter</h1>
          <p className="text-sm text-blue-100">Gemma 4 E2B (Offline)</p>
        </header>

        <main className="flex-1 overflow-y-auto p-4 space-y-4">
          {messages.length === 0 && (
             <div className="text-center text-gray-500 mt-10">
               Awaiting patient interaction...
             </div>
          )}
          {messages.map((msg, idx) => (
            <div key={idx} className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
              <div className={`max-w-[80%] p-3 rounded-lg ${
                msg.role === 'user' 
                  ? 'bg-blue-600 text-white rounded-br-none' 
                  : 'bg-white text-gray-800 shadow-sm rounded-bl-none border border-gray-200'
              }`}>
                <p className="text-sm md:text-base">{msg.content}</p>
                
                {/* MANUAL PLAY BUTTON FOR ASSISTANT MESSAGES */}
                {msg.role === 'assistant' && msg.languageCode && (
                  <button 
                    onClick={() => playAudio(msg.content, msg.languageCode)}
                    className="mt-2 flex items-center space-x-1 bg-blue-50 text-blue-700 px-3 py-1.5 rounded-md text-xs md:text-sm font-medium hover:bg-blue-100 transition-colors border border-blue-200"
                  >
                    <span>🔊</span>
                    <span>Play Audio</span>
                  </button>
                )}
              </div>
            </div>
          ))}
          {isTyping && (
            <div className="flex justify-start">
              <div className="bg-gray-200 text-gray-600 p-3 rounded-lg rounded-bl-none animate-pulse">
                Analyzing and formatting...
              </div>
            </div>
          )}
        </main>

        <footer className="p-4 bg-white border-t border-gray-200 sticky bottom-0 z-10">
          <div className="flex space-x-2 items-center">
            <button
              onMouseDown={startRecording}
              onMouseUp={stopRecording}
              onTouchStart={startRecording}
              onTouchEnd={stopRecording}
              className={`p-3 rounded-full text-white transition-colors ${isRecording ? 'bg-red-600 animate-pulse' : 'bg-gray-400 hover:bg-gray-500'}`}
              title="Hold to record audio"
            >
              🎙️
            </button>
            <input
              type="text"
              className="flex-1 border border-gray-300 rounded-lg px-4 py-2 focus:outline-none focus:ring-2 focus:ring-blue-600"
              placeholder="Type symptoms..."
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyPress={(e) => e.key === 'Enter' && handleSubmission(input, false)}
            />
            <button
              onClick={() => handleSubmission(input, false)}
              disabled={isTyping || !input.trim()}
              className="bg-blue-700 text-white px-4 md:px-6 py-2 rounded-lg font-medium hover:bg-blue-800 disabled:opacity-50 transition-colors"
            >
              Send
            </button>
          </div>
        </footer>
      </div>

      <div className="w-full md:w-1/2 min-h-[50vh] md:h-screen bg-gray-100 p-4 md:p-6 overflow-y-auto print:w-full print:bg-white print:p-0">
        <div className="flex justify-between items-center mb-6 border-b pb-2 print:border-b-2 print:border-black">
          <h2 className="text-xl md:text-2xl font-bold text-gray-800">Patient Chart (SOAP)</h2>
          
          {clinicalNote && (
            <div className="flex space-x-2 print:hidden">
              <button 
                onClick={exportToTxt}
                className="bg-gray-200 text-gray-700 px-2 md:px-3 py-1 rounded hover:bg-gray-300 text-sm font-medium"
              >
                📄 .TXT
              </button>
              <button 
                onClick={exportToPdf}
                className="bg-blue-600 text-white px-2 md:px-3 py-1 rounded hover:bg-blue-700 text-sm font-medium"
              >
                🖨️ PDF
              </button>
            </div>
          )}
        </div>
        
        {clinicalNote ? (
          <div className="space-y-4 md:space-y-6 print:space-y-4">
            <div className="bg-white p-3 md:p-4 rounded-lg shadow-sm border-l-4 border-blue-500 print:shadow-none print:border-l-0 print:p-0">
              <h3 className="font-semibold text-gray-700 uppercase tracking-wider text-xs md:text-sm mb-2 print:text-black print:border-b">Subjective</h3>
              <p className="text-sm md:text-base text-gray-900 print:text-black">{clinicalNote.Subjective}</p>
            </div>
            <div className="bg-white p-3 md:p-4 rounded-lg shadow-sm border-l-4 border-green-500 print:shadow-none print:border-l-0 print:p-0">
              <h3 className="font-semibold text-gray-700 uppercase tracking-wider text-xs md:text-sm mb-2 print:text-black print:border-b">Objective</h3>
              <p className="text-sm md:text-base text-gray-900 print:text-black">{clinicalNote.Objective}</p>
            </div>
            <div className="bg-white p-3 md:p-4 rounded-lg shadow-sm border-l-4 border-yellow-500 print:shadow-none print:border-l-0 print:p-0">
              <h3 className="font-semibold text-gray-700 uppercase tracking-wider text-xs md:text-sm mb-2 print:text-black print:border-b">Assessment</h3>
              <p className="text-sm md:text-base text-gray-900 print:text-black">{clinicalNote.Assessment}</p>
            </div>
            <div className="bg-white p-3 md:p-4 rounded-lg shadow-sm border-l-4 border-red-500 print:shadow-none print:border-l-0 print:p-0">
              <h3 className="font-semibold text-gray-700 uppercase tracking-wider text-xs md:text-sm mb-2 print:text-black print:border-b">Plan</h3>
              <p className="text-sm md:text-base text-gray-900 print:text-black">{clinicalNote.Plan}</p>
            </div>
          </div>
        ) : (
          <div className="flex h-40 md:h-full items-center justify-center text-gray-400 text-sm md:text-base print:hidden">
            <p>Chart is currently empty. Start a conversation to generate notes.</p>
          </div>
        )}
      </div>

    </div>
  );
}

export default App;