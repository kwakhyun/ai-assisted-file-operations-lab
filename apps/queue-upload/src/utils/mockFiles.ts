export function createMockFile(sizeMB: number, name: string) {
  return new File([new ArrayBuffer(sizeMB * 1024 * 1024)], name, {
    type: 'application/octet-stream'
  });
}
