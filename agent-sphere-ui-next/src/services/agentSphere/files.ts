import { API_PATHS } from '@/constants/endpoints';
import { request } from '../http';

export interface UploadedFileVO {
  fileKey: string;
  fileName?: string;
  contentType?: string;
  sizeBytes?: number;
}

export const filesApi = {
  upload: (file: File) => {
    const formData = new FormData();
    formData.append('file', file);
    return request<UploadedFileVO>(API_PATHS.FILES_UPLOAD, {
      method: 'POST',
      data: formData,
    });
  },
  uploadCommentAttachment: (file: File) => {
    const formData = new FormData();
    formData.append('file', file);
    return request<UploadedFileVO>(API_PATHS.FILES_COMMENT_ATTACHMENTS, {
      method: 'POST',
      data: formData,
    });
  },
  get: (fileKey: string) =>
    request<Blob>(API_PATHS.FILE_DETAIL(fileKey), { responseType: 'blob' }),
};
