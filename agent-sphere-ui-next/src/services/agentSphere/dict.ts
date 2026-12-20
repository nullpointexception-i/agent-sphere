import { API_PATHS } from '@/constants/endpoints';
import { request } from '../http';

export interface SystemDicEntry {
  id?: number;
  dicType: string;
  code: string;
  nameCn: string;
  nameEn: string;
  sortNo?: number;
  status?: string;
  remark?: string;
}

export const DIC_TYPE_POSITION = 'POSITION';

export const dictApi = {
  listActive: (type: string = DIC_TYPE_POSITION) =>
    request<SystemDicEntry[]>(API_PATHS.SYSTEM_DICT, { params: { type } }),
};
