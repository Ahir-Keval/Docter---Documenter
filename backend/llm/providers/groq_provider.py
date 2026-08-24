import json
import requests
import httpx
from typing import List, Dict, Any, Generator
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

class GroqProvider(LLMProvider):
    def __init__(self, api_key: str, model: str = "llama-3.1-8b-instant"):
        self.api_key = api_key
        self.model = model
        self.url = "https://api.groq.com/openai/v1/chat/completions"

    async def classify_batch(self, items: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
        input_data = json.dumps(items)
        prompt = PROMPT.format(input_data=input_data)
        
        headers = {
            "Authorization": f"Bearer {self.api_key}",
            "Content-Type": "application/json"
        }
        
        payload = {
            "model": self.model,
            "messages": [
                {"role": "system", "content": "You are a JSON-only response bot."},
                {"role": "user", "content": prompt}
            ],
            "response_format": {"type": "json_object"}
        }

        async with httpx.AsyncClient() as client:
            # We wrap the expected array in an object for response_format={"type": "json_object"}
            payload["messages"][1]["content"] += "\nReturn JSON in the format: {\"results\": [{\"id\": ..., \"role\": ...}]}"
            
            try:
                response = await client.post(self.url, headers=headers, json=payload, timeout=30.0)
                response.raise_for_status()
                data = response.json()
                content = data["choices"][0]["message"]["content"]
                result_json = json.loads(content)
                if "results" in result_json:
                    return result_json["results"]
                return result_json # fallback
            except Exception as e:
                print(f"Groq API Error: {e}")
                from fastapi import HTTPException
                raise HTTPException(status_code=502, detail=f"LLM Provider Error: {e}")

    async def test_connection(self) -> bool:
        headers = {
            "Authorization": f"Bearer {self.api_key}",
            "Content-Type": "application/json"
        }
        payload = {
            "model": self.model,
            "messages": [{"role": "user", "content": "Hi"}],
            "max_tokens": 5
        }
        async with httpx.AsyncClient() as client:
            try:
                res = await client.post(self.url, headers=headers, json=payload, timeout=5.0)
                return res.status_code == 200
            except Exception:
                return False

    def stream_completion(self, prompt: str, temperature: float = 0.3) -> Generator[str, None, None]:
        """Streams text tokens from Groq API for the given prompt."""
        try:
            resp = requests.post(
                self.url,
                headers={
                    "Authorization": f"Bearer {self.api_key}",
                    "Content-Type": "application/json"
                },
                json={
                    "model": self.model,
                    "messages": [{"role": "user", "content": prompt}],
                    "temperature": temperature,
                    "stream": True
                },
                timeout=60,
                stream=True
            )
            if resp.status_code != 200:
                return
            for line in resp.iter_lines():
                if line:
                    line = line.decode("utf-8")
                    if line.startswith("data: ") and line != "data: [DONE]":
                        try:
                            data = json.loads(line[6:])
                            content = data["choices"][0]["delta"].get("content")
                            if content:
                                yield content
                        except Exception:
                            pass
        except Exception as e:
            print(f"[GroqProvider] stream_completion error: {e}")
