FROM nextcloud:34-apache@sha256:143c5910670b7364debbbbe99a82924d96dfe0a5fcc00c2c8639b366ffc4916c
RUN apt-get update && apt-get install -y --no-install-recommends poppler-utils tesseract-ocr tesseract-ocr-deu tesseract-ocr-eng ocrmypdf qpdf && rm -rf /var/lib/apt/lists/*
RUN (pdftotext -v; tesseract --version; ocrmypdf --version; qpdf --version) > /usr/local/share/paperflow-ocr-versions.txt 2>&1
