import express, { Request, Response, NextFunction } from "express";


class Logger {

    public logReq(req: Request, res: Response, next: NextFunction): void {

        const method = req.method;
        const route = req.originalUrl
        const body = req.body ? JSON.stringify(req.body) : null;
        console.log(`${method} ${route} | body: ${body}`);
        next(); // Continue to next middleware / controller

    }


}

export const logger = new Logger();