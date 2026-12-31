from .base import LLMProvider

def get_provider(provider_type: str, api_key: str = "", model: str = "") -> LLMProvider | None:
    from .providers.groq_provider import GroqProvider
    from .providers.gemini_provider import GeminiProvider
    from .providers.ollama_provider import OllamaProvider
    from backend.rag.config import rag_settings

    if provider_type == "groq":
        key = api_key if api_key else rag_settings.GROQ_API_KEY
        return GroqProvider(api_key=key, model=model or "llama-3.1-8b-instant")
    elif provider_type == "gemini":
        return GeminiProvider(api_key=api_key, model=model or "gemini-3.5-flash-lite")
    elif provider_type == "ollama":
        return OllamaProvider(base_url=api_key or "http://localhost:11434", model=model or "llama3.2")
        
    return None
