import json
import httpx
from typing import List, Dict, Any
from backend.llm.base import LLMProvider

PROMPT = """You are an expert document structural analyzer.
I will give you a JSON array of document elements. Some are paragraphs, some are tables.
Your job is to classify each element into EXACTLY ONE of the following roles:
"title", "heading_1", "heading_2", "heading_3", "body_paragraph", "list_item", "quote", "caption", "table".

Input Elements:
{input_data}

Return ONLY a valid JSON array of objects, with each object containing "id" and "role".
Do not wrap it in markdown. Just the JSON array.
"""

class GeminiProvider(LLMProvider):
    def __init__(self, api_key: str, model: str = "gemini-3.5-flash-lite"):
        self.api_key = api_key
        self.model = model or "gemini-3.5-flash-lite"
        self.url = f"https://generativelanguage.googleapis.com/v1beta/models/{self.model}:generateContent?key={self.api_key}"

    async def classify_batch(self, items: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
        input_data = json.dumps(items)
        prompt = PROMPT.format(input_data=input_data)
        
        headers = {
            "Content-Type": "application/json"
        }
        
        payload = {
            "contents": [{
                "parts": [{"text": prompt}]
            }],
            "generationConfig": {
                "responseMimeType": "application/json"
            }
        }

        async with httpx.AsyncClient() as client:
            try:
                response = await client.post(self.url, headers=headers, json=payload, timeout=30.0)
                response.raise_for_status()
                data = response.json()
                content = data["candidates"][0]["content"]["parts"][0]["text"]
                return json.loads(content)
            except Exception as e:
                print(f"Gemini API Error: {e}")
                from fastapi import HTTPException
                raise HTTPException(status_code=502, detail=f"LLM Provider Error: {e}")

    async def test_connection(self) -> bool:
        headers = {
            "Content-Type": "application/json"
        }
        payload = {
            "contents": [{"parts": [{"text": "Hi"}]}]
        }
        async with httpx.AsyncClient() as client:
            try:
                res = await client.post(self.url, headers=headers, json=payload, timeout=5.0)
                return res.status_code == 200
            except Exception:
                return False
