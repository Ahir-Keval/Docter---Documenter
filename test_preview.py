import os
from backend.storage.session import SessionManager, BASE_DIR
from backend.preview.render import render_document_preview, get_page_image_base64, get_total_pages_count

if os.path.exists(BASE_DIR):
    sessions = os.listdir(BASE_DIR)
    print("Found sessions in BASE_DIR:", len(sessions))
    for s_id in sessions[:3]: # test first 3 sessions
        s_dir = os.path.join(BASE_DIR, s_id)
        orig = os.path.join(s_dir, "original.docx")
        fmt = os.path.join(s_dir, "formatted.docx")
        print(f"\nSession {s_id}:")
        print(f"  original.docx exists: {os.path.exists(orig)}")
        print(f"  formatted.docx exists: {os.path.exists(fmt)}")
        if os.path.exists(orig):
            res1 = render_document_preview(orig, s_dir, prefix="original_page")
            cnt1 = get_total_pages_count(s_dir, prefix="original_page")
            img1 = get_page_image_base64(s_dir, 1, prefix="original_page")
            print(f"  Original render: success={res1}, count={cnt1}, img_len={len(img1) if img1 else None}")
        if os.path.exists(fmt):
            res2 = render_document_preview(fmt, s_dir, prefix="formatted_page")
            cnt2 = get_total_pages_count(s_dir, prefix="formatted_page")
            img2 = get_page_image_base64(s_dir, 1, prefix="formatted_page")
            print(f"  Formatted render: success={res2}, count={cnt2}, img_len={len(img2) if img2 else None}")
