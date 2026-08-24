from abc import ABC, abstractmethod
from typing import List, Dict, Any, Generator

class LLMProvider(ABC):
    @abstractmethod
    async def classify_batch(self, items: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
        """
        Takes a list of items like:
        [{"id": 12, "text": "Something..."}, ...]
        
        Returns a list of classifications:
        [{"id": 12, "role": "heading_2"}, ...]
        
        The provider is responsible for forming the prompt and parsing the JSON response.
        """
        pass

    @abstractmethod
    async def test_connection(self) -> bool:
        """
        Test if the API key / URL is working.
        """
        pass

    def stream_completion(self, prompt: str, temperature: float = 0.3) -> Generator[str, None, None]:
        """
        Yields streamed text chunks for a given prompt.
        Override in providers that support streaming.
        Default: raises NotImplementedError so callers know to add a fallback.
        """
        raise NotImplementedError(f"{self.__class__.__name__} does not support stream_completion")
