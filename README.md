# 🏥 WardVoice: Offline-First Clinical Interpreter

An edge-AI application providing zero-latency English-to-Hausa medical translation and automated SOAP charting, built for resource-constrained clinical wards. 

## ⚙️ Tech Stack
* **Frontend:** React, Vite, Tailwind CSS
* **AI Backend:** Ollama (Gemma 4 E2B)
* **Audio:** Native Web Speech API

## 🚀 How to Run Locally

### 1. Install Ollama and the Gemma Model
You must have [Ollama](https://ollama.com/) installed on your machine.
Open your terminal and pull the model:
\`\`\`bash
ollama run gemma:2b
\`\`\`

### 2. Install Frontend Dependencies
Clone this repository, navigate to the folder, and install the required packages:
\`\`\`bash
npm install
\`\`\`

### 3. Start the Development Server
\`\`\`bash
npm run dev
\`\`\`
The application will be running at `http://localhost:5173`.