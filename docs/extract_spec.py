from pathlib import Path
from pdfminer.high_level import extract_text


def main():
    root = Path(__file__).resolve().parents[1]
    pdf = root / "Informe_ Aplicación para Exploración de Simetrías Musicales (Armonía Negativa y más).pdf"
    out = root / "docs" / "spec_extracted.txt"
    out.parent.mkdir(parents=True, exist_ok=True)
    text = extract_text(str(pdf))
    out.write_text(text, encoding="utf-8")
    print(f"Wrote {out}")


if __name__ == "__main__":
    main()

