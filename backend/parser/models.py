from pydantic import BaseModel, Field
from typing import List, Optional, Dict, Any

class RunModel(BaseModel):
    text: str
    font_name: Optional[str] = None
    font_size_pt: Optional[float] = None
    bold: bool = False
    italic: bool = False
    underline: bool = False

class ElementModel(BaseModel):
    id: int
    element_type: str = "paragraph" # "paragraph", "table", "image", etc.
    text: str
    runs: List[RunModel] = []
    
    # Heuristic features
    style_name: str = "Normal"
    indent_level: int = 0
    char_count: int = 0
    is_bold: bool = False # overall
    is_all_caps: bool = False
    position_index: int = 0
    
    # Classification results
    role: Optional[str] = None
    confidence: float = 0.0

class DocumentModel(BaseModel):
    elements: List[ElementModel] = []
    filename: str = ""

class FormattingPlanItem(BaseModel):
    id: str
    description: str
    enabled: bool = True
    confidence: Optional[float] = None
    element_id: Optional[int] = None

class FormattingPlan(BaseModel):
    session_id: str
    summary: Dict[str, Any]
    items: List[FormattingPlanItem]

class FormattingOptions(BaseModel):
    justify_body: bool = True
    auto_number_headings: bool = False
    format_figures: bool = True
    strict_cleanup: bool = True
    export_pdf: bool = False
