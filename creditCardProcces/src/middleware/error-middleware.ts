import { Request, Response, NextFunction } from "express";
import { ClientError } from "../models/client-error";

class ErrorMiddleware {

    // Reached only when no router matched the request.
    public routeNotFound(req: Request, res: Response, next: NextFunction): void {
        next(new ClientError(404, `Route ${req.method} ${req.originalUrl} not found`));
    }

    // Catch-all: any error thrown in a route (or passed to next(err)) ends up here.
    public catchAll(err: unknown, req: Request, res: Response, next: NextFunction): void {

        if (err instanceof ClientError) {
            res.status(err.status).json({ message: err.message });
            return;
        }

        // Malformed JSON body from express.json().
        if (err instanceof SyntaxError && "status" in err && err.status === 400) {
            res.status(400).json({ message: "Invalid JSON body" });
            return;
        }

        // Unknown error - log it and don't leak internals to the client.
        console.error(err);
        res.status(500).json({ message: "Internal server error" });
    }

}

export const errorMiddleware = new ErrorMiddleware();
