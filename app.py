import os
import uuid
from flask import Flask, render_template, request, send_file, jsonify
from PyPDF2 import PdfWriter, PdfReader
from werkzeug.utils import secure_filename

app = Flask(__name__)
app.config['MAX_CONTENT_LENGTH'] = 100 * 1024 * 1024  # 100MB limit
UPLOAD_FOLDER = '/tmp/pdf_merger'
os.makedirs(UPLOAD_FOLDER, exist_ok=True)


@app.route('/')
def index():
    return render_template('index.html')


@app.route('/upload', methods=['POST'])
def upload():
    if 'files' not in request.files:
        return jsonify({'error': 'No files provided'}), 400

    files = request.files.getlist('files')
    uploaded = []

    for file in files:
        if file.filename == '':
            continue
        if not file.filename.lower().endswith('.pdf'):
            return jsonify({'error': f'{file.filename} is not a PDF'}), 400

        file_id = str(uuid.uuid4())
        filename = secure_filename(file.filename)
        save_path = os.path.join(UPLOAD_FOLDER, f'{file_id}_{filename}')
        file.save(save_path)

        try:
            reader = PdfReader(save_path)
            pages = len(reader.pages)
        except Exception:
            os.remove(save_path)
            return jsonify({'error': f'Could not read {filename}'}), 400

        uploaded.append({'id': file_id, 'name': filename, 'pages': pages, 'path': save_path})

    return jsonify({'files': uploaded})


@app.route('/merge', methods=['POST'])
def merge():
    data = request.get_json()
    if not data or 'files' not in data:
        return jsonify({'error': 'No file list provided'}), 400

    file_list = data['files']
    if len(file_list) < 2:
        return jsonify({'error': 'At least 2 files required to merge'}), 400

    writer = PdfWriter()

    for item in file_list:
        path = item.get('path')
        if not path or not os.path.isfile(path):
            return jsonify({'error': f'File not found: {item.get("name", "unknown")}'}), 400
        if not os.path.abspath(path).startswith(UPLOAD_FOLDER):
            return jsonify({'error': 'Invalid file path'}), 400

        try:
            reader = PdfReader(path)
            for page in reader.pages:
                writer.add_page(page)
        except Exception as e:
            return jsonify({'error': f'Failed to read {item.get("name")}: {str(e)}'}), 500

    output_id = str(uuid.uuid4())
    output_path = os.path.join(UPLOAD_FOLDER, f'{output_id}_merged.pdf')

    with open(output_path, 'wb') as f:
        writer.write(f)

    output_name = data.get('outputName', 'merged') or 'merged'
    if not output_name.lower().endswith('.pdf'):
        output_name += '.pdf'

    return send_file(output_path, as_attachment=True, download_name=output_name, mimetype='application/pdf')


if __name__ == '__main__':
    app.run(debug=True, port=5000)
