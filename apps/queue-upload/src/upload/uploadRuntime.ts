const controllers = new Map<string, AbortController>();

export function registerUploadController(id: string, controller: AbortController) {
  controllers.set(id, controller);
}

export function unregisterUploadController(id: string, controller: AbortController) {
  if (controllers.get(id) === controller) {
    controllers.delete(id);
  }
}

export function abortUpload(id: string) {
  controllers.get(id)?.abort();
}
