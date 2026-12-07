export function onRequest(context: {
  request: Request;
  next(): Response | Promise<Response>;
}): Promise<Response>;
