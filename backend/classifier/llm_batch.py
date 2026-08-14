from typing import List
import asyncio
from backend.parser.models import ElementModel
from backend.llm.base import LLMProvider

async def refine_classifications_with_llm(elements: List[ElementModel], provider: LLMProvider, threshold: float = 0.70) -> List[ElementModel]:
    """
    Finds elements with confidence below the threshold and sends them in a batch to the LLM.
    Updates the elements in place with the LLM's classification.
    """
    low_conf_elements = [el for el in elements if el.confidence < threshold]
    
    if not low_conf_elements:
        return elements
        
    MAX_LLM_ITEMS = 120
    if len(low_conf_elements) > MAX_LLM_ITEMS:
        low_conf_elements = low_conf_elements[:MAX_LLM_ITEMS]
        
    # Prepare batch
    batch_items = []
    for el in low_conf_elements:
        item = {
            "id": el.id,
            "text": el.text[:300], # Truncate if very long to save tokens
            "type": el.element_type,
            "current_guess": el.role,
            "is_bold": el.is_bold
        }
        batch_items.append(item)
        
    # Call LLM in chunks to prevent timeouts on massive documents
    chunk_size = 30
    results = []
    consecutive_failures = 0
    for i in range(0, len(batch_items), chunk_size):
        if consecutive_failures >= 3:
            # Circuit breaker active
            break
            
        chunk = batch_items[i:i+chunk_size]
        success = False
        for attempt in range(3):
            try:
                chunk_res = await asyncio.wait_for(provider.classify_batch(chunk), timeout=15.0)
                if chunk_res:
                    results.extend(chunk_res)
                success = True
                consecutive_failures = 0
                break
            except Exception:
                await asyncio.sleep(2 ** attempt)
        if not success:
            consecutive_failures += 1
    
    if not results:
        return elements # Fallback to rule-based on failure
        
    # Map results back to elements
    result_map = {res.get("id"): res.get("role") for res in results if isinstance(res, dict) and "id" in res and "role" in res}
    
    for el in low_conf_elements:
        if el.id in result_map:
            new_role = result_map[el.id]
            if new_role:
                el.role = new_role
                el.confidence = 0.85 # Mark as LLM classified with decent confidence
                
    return elements
