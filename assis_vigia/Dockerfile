FROM python:3.12-slim
RUN apt-get update && apt-get install -y --no-install-recommends tzdata && rm -rf /var/lib/apt/lists/*
RUN pip install --no-cache-dir onnxruntime==1.32.0 numpy==2.6.0 pillow==13.0.0 websocket-client==1.9.2
ENV PYTHONUNBUFFERED=1
# Modelos YOLOX (Megvii, licença Apache 2.0), conferidos pela soma SHA-256
ADD https://github.com/Megvii-BaseDetection/YOLOX/releases/download/0.1.1rc0/yolox_nano.onnx /models/nano.onnx
ADD https://github.com/Megvii-BaseDetection/YOLOX/releases/download/0.1.1rc0/yolox_tiny.onnx /models/tiny.onnx
RUN echo "c789161ed43c8269fcd4e67c67eeeb4e80c622da2eb296a20bc6007bd18a0b7d  /models/nano.onnx" | sha256sum -c - \
 && echo "427cc366d34e27ff7a03e2899b5e3671425c262ea2291f88bb942bc1cc70b0f7  /models/tiny.onnx" | sha256sum -c -
COPY app.py card.js /app/
COPY web /app/web
CMD ["python", "/app/app.py"]
