import os
import subprocess
import base64
import threading
import uuid

_soffice_lock = threading.Lock()

def render_document_preview(doc_path: str, output_dir: str, prefix: str = "formatted_page", force_rerender: bool = False):
    """
    1. Converts DOCX to PDF using LibreOffice (thread-safe with isolated user profile)
    2. Renders PDF to PNG images using pdftoppm with specified prefix ('formatted_page' or 'original_page')
    """
    if not os.path.exists(doc_path):
        return False
        
    temp_pdf_name = f"preview_{prefix}.pdf"
    pdf_path = os.path.join(output_dir, temp_pdf_name)
    
    if force_rerender:
        for fname in os.listdir(output_dir):
            if (fname.startswith(f"{prefix}-") or fname == temp_pdf_name or fname.endswith(".pdf")) and not fname.startswith("original"):
                try:
                    os.remove(os.path.join(output_dir, fname))
                except Exception:
                    pass
    elif get_total_pages_count(output_dir, prefix=prefix) > 0 and get_page_image_base64(output_dir, 1, prefix=prefix):
        return True

    # Unique user profile path to avoid LibreOffice lock conflicts during concurrent calls
    unique_profile_dir = os.path.join("/tmp", f"soffice_prof_{uuid.uuid4().hex}")
    os.makedirs(unique_profile_dir, exist_ok=True)

    # 1. Convert to PDF using thread lock + isolated profile
    with _soffice_lock:
        try:
            subprocess.run([
                "soffice", 
                f"-env:UserInstallation=file://{unique_profile_dir}",
                "--headless", 
                "--convert-to", "pdf", 
                "--outdir", output_dir, 
                doc_path
            ], check=True, capture_output=True, timeout=35)
        except subprocess.CalledProcessError as e:
            print(f"LibreOffice conversion failed: {e.stderr}")
            return False
        except Exception as e:
            print(f"Failed to run LibreOffice: {e}")
            return False
        finally:
            # Cleanup temp profile
            try:
                import shutil
                shutil.rmtree(unique_profile_dir, ignore_errors=True)
            except Exception:
                pass
        
    # Find generated PDF (LibreOffice names it <basename>.pdf)
    base_name = os.path.splitext(os.path.basename(doc_path))[0]
    generated_pdf = os.path.join(output_dir, f"{base_name}.pdf")
    
    if os.path.exists(generated_pdf) and generated_pdf != pdf_path:
        try:
            if os.path.exists(pdf_path):
                os.remove(pdf_path)
            os.rename(generated_pdf, pdf_path)
        except Exception:
            pdf_path = generated_pdf
        
    if not os.path.exists(pdf_path):
        return False
        
    # 2. Render PDF pages to PNG using pdftoppm
    png_prefix = os.path.join(output_dir, prefix)
    try:
        subprocess.run([
            "pdftoppm",
            "-r", "100", # 100 DPI
            "-png",
            pdf_path,
            png_prefix
        ], check=True, capture_output=True, timeout=30)
    except subprocess.CalledProcessError as e:
        print(f"pdftoppm failed: {e.stderr}")
        return False
        
    return True


def get_total_pages_count(session_dir: str, prefix: str = "formatted_page") -> int:
    """Returns the total number of page PNGs rendered for the given prefix."""
    count = 0
    if not os.path.exists(session_dir):
        return 1
    for filename in os.listdir(session_dir):
        if filename.startswith(f"{prefix}-") and filename.endswith(".png"):
            count += 1
    if count == 0 and prefix == "formatted_page":
        for filename in os.listdir(session_dir):
            if filename.startswith("page-") and filename.endswith(".png"):
                count += 1
    return max(1, count)


def get_page_image_base64(session_dir: str, page: int, prefix: str = "formatted_page") -> str | None:
    """
    Returns base64 encoded string of the requested page PNG.
    """
    prefixes_to_try = [prefix]
    if prefix == "formatted_page":
        prefixes_to_try.append("page")

    for pfx in prefixes_to_try:
        for padding in ["", "0", "00"]:
            formatted_num = f"{page:0{len(padding)+1}d}"
            img_path = os.path.join(session_dir, f"{pfx}-{formatted_num}.png")
            if os.path.exists(img_path):
                with open(img_path, "rb") as f:
                    return base64.b64encode(f.read()).decode("utf-8")

        for filename in os.listdir(session_dir):
            if filename.startswith(f"{pfx}-") and filename.endswith(".png"):
                try:
                    num = int(filename.split("-")[1].split(".")[0])
                    if num == page:
                        img_path = os.path.join(session_dir, filename)
                        with open(img_path, "rb") as f:
                            return base64.b64encode(f.read()).decode("utf-8")
                except Exception:
                    pass

    return None
