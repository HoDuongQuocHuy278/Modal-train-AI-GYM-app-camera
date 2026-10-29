import cv2

# Thay bằng URL RTSP thực tế của camera
rtsp_url = "rtsp://USER:PASSWORD@IP:PORT/PATH"

cap = cv2.VideoCapture(rtsp_url)

if not cap.isOpened():
    print("Không kết nối được camera")
    exit()

while True:
    ret, frame = cap.read()

    if not ret:
        print("Không đọc được hình ảnh")
        break

    cv2.imshow("IMOU CAMERA", frame)

    if cv2.waitKey(1) & 0xFF == ord("q"):
        break

cap.release()
cv2.destroyAllWindows()