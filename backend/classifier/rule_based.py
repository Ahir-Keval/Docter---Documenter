import re
from typing import List, Tuple
from backend.parser.models import ElementModel

# Pre-compiled regex patterns
BULLET_LIST_PATTERN = re.compile(r'^\s*[•\-\*o]\s+')
NUMBERED_LIST_PATTERN = re.compile(r'^\s*(\d+|[a-zA-Z])[\.\)]\s+')
DECIMAL_HEADING_PATTERN = re.compile(r'^\s*\d+\.\d+(\.\d+)*\s+[A-Z]')
CAPTION_PATTERN = re.compile(r'^\s*(figure|fig\.|table|chart|diagram|listing|illustration)\s+\d+[\.\:]', re.IGNORECASE)
CALLOUT_PATTERN = re.compile(r'^\s*(note|warning|important|tip|caution|notice|key takeaway)\s*\:', re.IGNORECASE)
REF_PATTERN = re.compile(r'^\s*(\[\d+\]|\d+\.\s+[A-Z])')


def _first_line(text: str) -> str:
    for line in text.splitlines():
        if line.strip():
            return line.strip()
    return text.strip()


def score_element(element: ElementModel) -> Tuple[str, float]:
    if element.element_type == "table":
        return "table", 1.0

    scores = {
        "title": 0.0,
        "heading_1": 0.0,
        "heading_2": 0.0,
        "heading_3": 0.0,
        "body_paragraph": 0.0,
        "list_item": 0.0,
        "quote": 0.0,
        "caption": 0.0,
        "callout": 0.0,
        "reference": 0.0,
    }

    text = element.text.strip()
    style = element.style_name.lower()
    first_line = _first_line(text)

    # 1. Word style signals
    if "heading 1" in style:
        scores["heading_1"] += 0.95
    elif "heading 2" in style:
        scores["heading_2"] += 0.95
    elif "heading 3" in style:
        scores["heading_3"] += 0.95
    elif "title" in style:
        scores["title"] += 0.95
    elif "list" in style:
        scores["list_item"] += 0.95
    elif "caption" in style:
        scores["caption"] += 0.95
    elif "quote" in style:
        scores["quote"] += 0.95

    # 2. Container patterns
    if CAPTION_PATTERN.match(text):
        scores["caption"] += 0.95
    if CALLOUT_PATTERN.match(text):
        scores["callout"] += 0.90
    if text.startswith(">") or text.startswith('"') or text.startswith('“'):
        scores["quote"] += 0.85
    if REF_PATTERN.match(text) and element.char_count > 35:
        scores["reference"] += 0.75

    # 3. List pattern detection (Bullets and Numbered Lists)
    is_bullet = BULLET_LIST_PATTERN.match(text) is not None
    is_numbered_list = NUMBERED_LIST_PATTERN.match(text) is not None

    if is_bullet or is_numbered_list:
        scores["list_item"] += 0.90

    # 4. Decimal section headings (e.g. 1.0 Executive Summary, 2.1 Methods)
    if DECIMAL_HEADING_PATTERN.match(first_line):
        scores["heading_1"] += 0.90

    # 5. Font size + bold heuristics
    max_font_size = 0.0
    for run in element.runs:
        if run.font_size_pt and run.font_size_pt > max_font_size:
            max_font_size = run.font_size_pt

    # Only score as Heading if NOT a clear bullet or list item
    if not (is_bullet or is_numbered_list):
        if max_font_size >= 20.0 and element.is_bold:
            scores["title"] += 0.85
        elif max_font_size >= 16.0 and element.is_bold:
            scores["heading_1"] += 0.75
        elif max_font_size >= 14.0 and element.is_bold:
            scores["heading_2"] += 0.70
        elif element.is_bold and 0 < element.char_count < 80:
            scores["heading_2"] += 0.50

        if element.is_all_caps and 0 < element.char_count < 80:
            scores["heading_2"] += 0.60

    if element.char_count > 300 and not scores["reference"] > 0.5:
        scores["body_paragraph"] += 0.90
    elif element.char_count > 100 and not element.is_bold and max_font_size <= 12.0:
        scores["body_paragraph"] += 0.80

    if element.position_index == 0 and element.char_count < 200:
        scores["title"] += 0.60

    best_role = "body_paragraph"
    best_score = 0.3

    for role, score in scores.items():
        if score > best_score:
            best_score = score
            best_role = role

    final_confidence = min(best_score, 0.99)
    return best_role, final_confidence


def classify_elements(elements: List[ElementModel]) -> List[ElementModel]:
    """
    Run rule-based classification over all elements with a contextual sequence pass.
    """
    # Pass 1: Individual scoring
    for element in elements:
        role, confidence = score_element(element)
        element.role = role
        element.confidence = confidence

    # Pass 2: Contextual sequence check
    # If 2 or more adjacent elements start with sequential list items (1., 2., 3., etc.),
    # force them to list_item so list sequences are never turned into headings!
    i = 0
    while i < len(elements):
        seq_count = 0
        j = i
        while j < len(elements):
            txt = elements[j].text.strip()
            if BULLET_LIST_PATTERN.match(txt) or NUMBERED_LIST_PATTERN.match(txt):
                seq_count += 1
                j += 1
            else:
                break

        if seq_count >= 2:
            # Found a list sequence of 2+ items! Force all items in sequence to list_item
            for k in range(i, j):
                elements[k].role = "list_item"
                elements[k].confidence = 0.95
            i = j
        else:
            i += 1

    return elements
