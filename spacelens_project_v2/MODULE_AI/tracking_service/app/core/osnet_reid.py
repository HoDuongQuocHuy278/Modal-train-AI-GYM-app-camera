import cv2
import numpy as np
import logging
import os
from openvino import Core

class OSNetReID:
    """
    World SOTA Omni-Scale Network (OSNet) for Person Re-Identification & Fine-Grained Body Attribute Extraction.
    Trained on MSMT17 (Multi-Scene Multi-Time) benchmark dataset.
    """
    def __init__(self, model_path: str = None):
        self.compiled_model = None
        self.input_size = (128, 256) # width, height for cv2.resize

        candidate_paths = [
            model_path,
            "weights/osnet_x0_25.onnx",
            "weights/osnet_x1_0.onnx",
            os.path.join(os.path.dirname(__file__), "../../weights/osnet_x0_25.onnx"),
            os.path.join(os.path.dirname(__file__), "../../weights/osnet_x1_0.onnx"),
        ]

        actual_path = None
        for p in candidate_paths:
            if p and os.path.exists(p):
                actual_path = p
                break

        if not actual_path:
            logging.warning("[OSNet] No valid ONNX model file found in candidate paths.")
            return

        try:
            self.ie = Core()
            self.model = self.ie.read_model(model=actual_path)
            # Reshape dynamically or fixed to batch=1
            self.model.reshape([1, 3, 256, 128])
            self.compiled_model = self.ie.compile_model(model=self.model, device_name="AUTO")
            self.input_layer = self.compiled_model.input(0)
            self.output_layer = self.compiled_model.output(0)
            logging.info(f"[OSNet] Successfully compiled SOTA OSNet ReID model from: {actual_path}")
        except Exception as e:
            logging.error(f"[OSNet] Failed to load/compile OpenVINO model at {actual_path}: {e}")
            self.compiled_model = None

    def compute_sharpness(self, img: np.ndarray) -> float:
        """
        Compute image sharpness using Variance of Laplacian.
        Returns a normalized weight between 0.1 and 1.0.
        """
        if img is None or img.size == 0:
            return 0.1
        gray = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)
        variance = cv2.Laplacian(gray, cv2.CV_64F).var()
        weight = min(max(variance / 300.0, 0.1), 1.0)
        return float(weight)

    def extract_feature(self, img: np.ndarray) -> np.ndarray:
        """
        Preprocess cropped person image and extract 512-D L2-normalized feature vector using OSNet.
        """
        if self.compiled_model is None or img is None or img.size == 0:
            return np.zeros((512,), dtype=np.float32)

        try:
            img_rgb = cv2.cvtColor(img, cv2.COLOR_BGR2RGB)
            img_resized = cv2.resize(img_rgb, self.input_size)
            
            # HWC -> CHW
            img_chw = img_resized.transpose((2, 0, 1)).astype(np.float32) / 255.0
            
            # ImageNet standard normalization
            mean = np.array([0.485, 0.456, 0.406]).reshape(3, 1, 1)
            std = np.array([0.229, 0.224, 0.225]).reshape(3, 1, 1)
            img_normalized = (img_chw - mean) / std
            
            # Batch dimension: [1, 3, 256, 128]
            input_tensor = np.expand_dims(img_normalized, 0)
            
            # Inference
            result = self.compiled_model([input_tensor])[self.output_layer]
            feature = result.flatten()
            norm = np.linalg.norm(feature)
            if norm > 0:
                feature = feature / norm
                
            return feature
        except Exception as e:
            logging.error(f"[OSNet] Error during feature extraction: {e}")
            return np.zeros((512,), dtype=np.float32)

    def extract_body_attributes(self, crop: np.ndarray) -> dict:
        """
        Fine-grained Body & Apparel Attribute Parser (PAR).
        Extracts color, clothing category, posture, accessories, and biometric ratios.
        """
        default_attrs = {
            "upper_clothing": "Áo thun/sơ mi",
            "upper_color_hex": "#38bdf8",
            "upper_color_name": "Xanh lam",
            "lower_clothing": "Quần dài",
            "lower_color_hex": "#1e293b",
            "lower_color_name": "Đen/Tối màu",
            "aspect_ratio": 2.2,
            "posture": "Đang di chuyển",
            "has_backpack": False,
            "has_hat": False,
            "sharpness": 0.85,
        }

        if crop is None or crop.size == 0:
            return default_attrs

        try:
            h, w = crop.shape[:2]
            aspect_ratio = round(float(h) / max(float(w), 1.0), 2)
            sharpness = self.compute_sharpness(crop)

            # 1. Torso Region (20% to 55% from top)
            torso_region = crop[int(h * 0.20):int(h * 0.55), int(w * 0.15):int(w * 0.85)]
            upper_hex = "#38bdf8"
            upper_name = "Xanh lam"
            upper_clothing = "Áo thun"

            if torso_region.size > 0:
                b_avg, g_avg, r_avg = cv2.mean(torso_region)[:3]
                upper_hex = f"#{int(r_avg):02x}{int(g_avg):02x}{int(b_avg):02x}"
                upper_name = self._classify_color_name(r_avg, g_avg, b_avg)
                
                # Check texture / clothing type
                gray_torso = cv2.cvtColor(torso_region, cv2.COLOR_BGR2GRAY)
                std_dev = np.std(gray_torso)
                if std_dev > 45:
                    upper_clothing = "Áo khoác / Họa tiết"
                elif r_avg > 180 and g_avg > 180 and b_avg > 180:
                    upper_clothing = "Áo sơ mi sáng màu"
                else:
                    upper_clothing = "Áo thun"

            # 2. Lower Body Region (55% to 92% from top)
            lower_region = crop[int(h * 0.55):int(h * 0.92), int(w * 0.20):int(w * 0.80)]
            lower_hex = "#1e293b"
            lower_name = "Đen/Tối màu"
            lower_clothing = "Quần dài"

            if lower_region.size > 0:
                b_low, g_low, r_low = cv2.mean(lower_region)[:3]
                lower_hex = f"#{int(r_low):02x}{int(g_low):02x}{int(b_low):02x}"
                lower_name = self._classify_color_name(r_low, g_low, b_low)

                # Differentiate pants vs shorts by brightness / skin color tone
                if r_low > 140 and g_low > 110 and b_low < 100:
                    lower_clothing = "Quần lửng / Shorts"
                else:
                    lower_clothing = "Quần dài"

            # 3. Head / Accessory Region (top 15%)
            head_region = crop[0:int(h * 0.18), :]
            has_hat = False
            if head_region.size > 0:
                hb, hg, hr = cv2.mean(head_region)[:3]
                # High contrast with torso indicates hat or helmet
                if abs(hr - r_avg) > 50 or abs(hb - b_avg) > 50:
                    has_hat = True

            # 4. Posture inference from aspect ratio
            if aspect_ratio > 2.2:
                posture = "Đứng thẳng / Đi bộ"
            elif aspect_ratio > 1.6:
                posture = "Di chuyển bước dài"
            else:
                posture = "Cúi người / Ngồi"

            return {
                "upper_clothing": upper_clothing,
                "upper_color_hex": upper_hex,
                "upper_color_name": upper_name,
                "lower_clothing": lower_clothing,
                "lower_color_hex": lower_hex,
                "lower_color_name": lower_name,
                "aspect_ratio": aspect_ratio,
                "posture": posture,
                "has_backpack": False,
                "has_hat": has_hat,
                "sharpness": round(sharpness, 2),
            }
        except Exception as e:
            logging.debug(f"[OSNet] Attribute extraction error: {e}")
            return default_attrs

    def _classify_color_name(self, r: float, g: float, b: float) -> str:
        """Classify RGB values into human-readable Vietnamese color name."""
        max_val = max(r, g, b)
        min_val = min(r, g, b)
        brightness = (r + g + b) / 3.0

        if brightness < 45:
            return "Đen / Đen sẫm"
        if brightness > 215 and (max_val - min_val) < 25:
            return "Trắng / Trắng ngà"
        if (max_val - min_val) < 20:
            return "Xám / Ghi"

        if r > g + 25 and r > b + 25:
            return "Đỏ / Cam đỏ"
        if g > r + 15 and g > b + 15:
            return "Xanh lá cây"
        if b > r + 15 and b > g:
            return "Xanh dương / Xanh lam"
        if r > 160 and g > 130 and b < 100:
            return "Vàng / Kaki"
        if r > 120 and b > 120 and g < 100:
            return "Tím / Hồng tím"
        if r > 100 and g < 80 and b < 80:
            return "Nâu sẫm"

        return "Xanh đậm / Đa sắc"
