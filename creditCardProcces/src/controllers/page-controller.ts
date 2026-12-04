
import express, { Request, Response, Router } from "express";
import { sessionCache } from "../services/session-cache";
import { ClientError } from "../models/client-error";


class PageController {

    public router: Router = express.Router();

    public constructor() {
        this.router.get("/api/form/:sessionUid", (req: Request, res: Response) => {

            const sessionUid = req.params.sessionUid as string;

            if (!sessionCache.check(sessionUid)) throw new ClientError(404, `Session ${sessionUid} not found`);

            // Description and price come from the stored form, not the URL.
            const { description, price } = sessionCache.get(sessionUid);

            res.render(`index`, { title: `NORTHWIND`, message1: "Northwind Traders Credit Card Proccesing.", message2: `${description} + price: ${price}` })
        });
    }




}

export const pageController = new PageController();