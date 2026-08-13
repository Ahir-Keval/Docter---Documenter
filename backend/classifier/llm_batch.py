from typing import List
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
        
    # Prepare batch
    batch_items = []
    for el in low_conf_elements:
        item = {
            "id": el.id,
            "text": el.text[:500], # Truncate if very long to save tokens
            "type": el.element_type,
            "current_guess": el.role,
            "is_bold": el.is_bold
        }
        batch_items.append(item)
        
    # Call LLM in chunks to prevent timeouts on massive documents
    chunk_size = 40
    results = []
    for i in range(0, len(batch_items), chunk_size):
        chunk = batch_items[i:i+chunk_size]
        try:
            chunk_res = await provider.classify_batch(chunk)
            if chunk_res:
                results.extend(chunk_res)
        except Exception:
            pass # Continue with what we have
    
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
