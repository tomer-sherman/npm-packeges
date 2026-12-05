
import express, { Request, Response, Router } from "express";
import { formService } from "../services/form-service";
import { PaymentFormModel } from "../models/payment-form";
import { CardModel } from "../models/card";
import { cardProcces } from "../services/card-procces";
import { webHookService } from "../services/webhook-route";
import { sessionCache } from "../services/session-cache";

export type CardProccesResponse = {
    success: boolean;
    redirectUrl: string;
}

class PaymentController {

    public router: Router = express.Router();

    public constructor() {
        this.router.post("/api/get-payment-form", this.getPaymentFormUrl);
        this.router.post("/api/procces-card-details/:sessionUid", this.proccesCardDetails)
    }

    private async getPaymentFormUrl(req: Request, res: Response): Promise<void> {

        const form = new PaymentFormModel(req.body);
        const formUrl = await formService.generatePaymentForm(form);
        res.status(201).json(formUrl);
    }

    private async proccesCardDetails(req: Request, res: Response): Promise<void> {

        const card = new CardModel(req.body);
        const sessionUid = req.params.sessionUid as string;
        const cardRes = await cardProcces.procces(card, sessionUid);

        if (cardRes.success) {
            // Read before sending - sendWebhook removes the session from the cache.
            const targetUrl = sessionCache.get(sessionUid).domainUrl;

            // Fire-and-forget: a failed webhook is logged, it must never crash the server.
            webHookService.sendWebhook(sessionUid).catch((err: unknown) => {
                const reason = err instanceof Error ? err.message || (err as NodeJS.ErrnoException).code || err.name : String(err);
                console.warn(`Webhook to ${targetUrl} failed: ${reason}`);
            });
        }

        res.status(201).json(cardRes);

    }


}

export const paymentController = new PaymentController();