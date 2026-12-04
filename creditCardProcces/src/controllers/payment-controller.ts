
import express, { Request, Response, Router } from "express";
import { formService } from "../services/form-service";
import { PaymentFormModel } from "../models/payment-form";
import { CardModel } from "../models/card";
import { cardProcces } from "../services/card-procces";
import { webHookService } from "../services/webhook-route";

export type CardProccesResponse = {
    succes: boolean;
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

        if (cardRes.succes) { webHookService.sendWebhook(sessionUid) }

        res.status(201).json(cardRes);

    }


}

export const paymentController = new PaymentController();