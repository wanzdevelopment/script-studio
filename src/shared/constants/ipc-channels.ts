export const IPC_CHANNELS = {
  SYSTEM_PING: "system:ping",
  SYSTEM_GET_INFO: "system:get-info",
  SYSTEM_GET_SECURITY_STATUS: "system:get-security-status",
} as const;

export type IpcChannel = (typeof IPC_CHANNELS)[keyof typeof IPC_CHANNELS];

export const ALLOWED_IPC_CHANNELS: ReadonlySet<string> = new Set<string>(
  Object.values(IPC_CHANNELS)
);

export function isAllowedIpcChannel(channel: string): channel is IpcChannel {
  return ALLOWED_IPC_CHANNELS.has(channel);
}
