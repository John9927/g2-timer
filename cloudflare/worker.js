import widgetHandler from '../server/widget.js';

export default {
  fetch(request) {
    if (new URL(request.url).pathname !== '/api/widget') {
      return new Response('Not found', { status: 404 });
    }

    const headers = new Headers();
    const response = {
      statusCode: 200,
      setHeader(name, value) { headers.set(name, value); },
      end(body) { this.body = body; },
    };
    widgetHandler(request, response);
    return new Response(response.body, { headers, status: response.statusCode });
  },
};
