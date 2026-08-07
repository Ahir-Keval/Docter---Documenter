# AI Document Formatter

An automated document formatting application that transforms unstructured `.docx` files into professionally styled documents.

## Features

- **Structural Parsing:** Detects headings, lists, tables, and paragraphs based on metadata and heuristics.
- **AI Classification:** Uses LLMs (Groq, Gemini, or local Ollama) to classify ambiguous text roles (e.g. distinguishing a title from a heading).
- **Template Application:** Automatically normalizes fonts, margins, sizes, and styles based on selected templates (Business Report, Academic Paper).
- **Review & Approve Pipeline:** Allows users to preview detected structure and opt-in/out of formatting suggestions.
- **Local Preview Engine:** Utilizes LibreOffice `soffice` headless and `pdftoppm` to generate high-quality visual previews in the browser.

## Tech Stack

- **Backend:** FastAPI, `python-docx`, `lxml`
- **Frontend:** React, Vite, Zustand, TailwindCSS
- **Storage:** Ephemeral session storage (`tempfile`)

## Prerequisites

- Python 3.10+
- Node.js 18+
- LibreOffice (`soffice` command available in PATH)
- Poppler-utils (`pdftoppm` command available in PATH)

## Setup and Running

1. **Clone the repository.**
2. **Install Backend Dependencies:**
   ```bash
   python3 -m venv venv
   source venv/bin/activate
   pip install -r requirements.txt
   ```
3. **Install Frontend Dependencies:**
   ```bash
   cd frontend
   npm install
   cd ..
   ```
4. **Start Both Servers:**
   ```bash
   ./start.sh
   ```
   * The backend API will be available at `http://localhost:8000`
   * The frontend application will be available at `http://localhost:5173`

## Usage

1. Open `http://localhost:5173` in your browser.
2. Provide a `.docx` file (you can use the generated `test_messy.docx` by running `python3 generate_test_doc.py`).
3. Select a Template (e.g., Business Report).
4. Review the AI-generated Formatting Plan.
5. Approve and wait for formatting.
6. Preview the result and download the clean `.docx` file.

## Settings (BYOK)

Click the gear icon in the top right to configure your LLM provider. You can provide a Groq API key, Google Gemini API key, or point it to a local Ollama instance (e.g., `http://localhost:11434` running `llama3`). Keys are stored locally in browser memory.
