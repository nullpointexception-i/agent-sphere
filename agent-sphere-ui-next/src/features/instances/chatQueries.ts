import type { RequestOptions } from '@/services/http';
import { instanceApi } from '@/services/agentSphere/instances';
import { modelApi } from '@/services/agentSphere/models';
import { PERSONAL_INSTANCE_SCOPE } from './constants';

export function fetchPersonalChatInstances(options?: RequestOptions) {
  return instanceApi.listMine(options);
}

export function fetchPersonalModelRoutes(options?: RequestOptions) {
  return modelApi.routes({ scope: PERSONAL_INSTANCE_SCOPE }, options);
}
