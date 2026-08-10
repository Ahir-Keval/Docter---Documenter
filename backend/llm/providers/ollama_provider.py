import json
import httpx
from typing import List, Dict, Any
from backend.llm.base import LLMProvider

PROMPT = """You are an expert document structural analyzer.
I will give you a JSON array of document elements. Some are paragraphs, some are tables.
Your job is to classify each element into EXACTLY ONE of the following roles:
"title", "heading_1", "heading_2", "heading_3", "body_paragraph", "list_item", "quote", "caption", "table".

Return ONLY a valid JSON array of objects, with each object containing "id" and "role".
Do not wrap it in markdown. Just the JSON array.

Input Elements:
{input_data}
"""

class OllamaProvider(LLMProvider):
    def __init__(self, base_url: str = "http://localhost:11434", model: str = "llama3.2"):
        self.url = f"{base_url.rstrip('/')}/api/chat"
        self.model = model

    async def classify_batch(self, items: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
        input_data = json.dumps(items)
        prompt = PROMPT.format(input_data=input_data)
        
        payload = {
            "model": self.model,
            "messages": [
                {"role": "system", "content": "You are a JSON-only response bot."},
                {"role": "user", "content": prompt}
            ],
            "stream": False,
            "format": "json"
        }

        async with httpx.AsyncClient() as client:
            try:
                response = await client.post(self.url, json=payload, timeout=60.0)
                response.raise_for_status()
                data = response.json()
                content = data["message"]["content"]
                result_json = json.loads(content)
                
                if isinstance(result_json, dict) and "results" in result_json:
                    return result_json["results"]
                elif isinstance(result_json, list):
                    return result_json
                return []
            except Exception as e:
                print(f"Ollama API Error: {e}")
                from fastapi import HTTPException
                raise HTTPException(status_code=502, detail=f"LLM Provider Error: {e}")

    async def test_connection(self) -> bool:
        payload = {
            "model": self.model,
            "messages": [{"role": "user", "content": "Hi"}],
            "stream": False
        }
        async with httpx.AsyncClient() as client:
            try:
                res = await client.post(self.url, json=payload, timeout=5.0)
                return res.status_code == 200
            except Exception:
                return False
