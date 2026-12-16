// The route handlers read JSON bodies without a schema, as they did on
// Next.js, where json() returns any. @types/node (a dependency of other
// packages) makes it return unknown. Keep any for Request and Response.
/* eslint-disable @typescript-eslint/no-explicit-any */
interface Request {
  json(): Promise<any>;
}
interface Response {
  json(): Promise<any>;
}
