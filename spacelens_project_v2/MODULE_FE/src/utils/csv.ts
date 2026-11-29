/**
 * CSV EXPORT UTILITY
 * Hỗ trợ xuất file CSV chuẩn UTF-8 (kèm BOM \uFEFF để hiển thị đúng tiếng Việt trên Excel)
 */
export function downloadCsvFile(filename: string, content: string): void {
  const csvWithBom = content.startsWith('\uFEFF') ? content : `\uFEFF${content}`;
  const blob = new Blob([csvWithBom], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename.endsWith('.csv') ? filename : `${filename}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export const DEMO_CSV_EXPORTS: Record<string, string> = {
  dashboard: 'Khu vực,Hiện diện,Sức chứa,Mức sử dụng\nTạ tự do,38,45,84%\nTim mạch,54,80,68%\nChức năng,30,45,67%\nPhục hồi,20,40,50%\n',
  heatmap: 'Khu vực,Hiện diện,Sức chứa\nTạ tự do,38,45\nTim mạch,54,80\nChức năng,30,45\nPhục hồi,20,40\n',
  journey: 'Nhóm đầu tiên,Lượt ghé,Tỷ lệ\nTim mạch,524,42%\nTạ và sức mạnh,449,36%\nChức năng,275,22%\n',
  dwell: 'Vùng,Thời lượng trung bình (phút)\nTạ tự do,48\nTim mạch,42\nChức năng,36\nPhục hồi,22\n',
  reports: 'Khu vực,Hiện diện,Sức chứa\nTạ tự do,38,45\nTim mạch,54,80\nChức năng,30,45\nPhục hồi,20,40\n',
  logs: 'Thời gian,Nguồn,Sự kiện,Mức độ\n16:45,CAM-01,Đồng bộ trạng thái,Thông tin\n16:31,CAM-07,Đã kết nối lại,Thông tin\n16:30,CAM-07,Gián đoạn đã xử lý,Đã xử lý\n16:12,Hệ thống,Kiểm tra hoàn tất,Thông tin\n15:48,CAM-03,Cập nhật vùng,Thông tin\n',
};
