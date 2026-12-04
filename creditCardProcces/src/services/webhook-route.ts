import { PaymentFormModel } from "../models/payment-form";
import { sessionCache } from "./session-cache";
import axios from "axios"
import crypto from 'node:crypto';

class WebHookService {

    public async sendWebhook(sessionUid: string): Promise<void> {

        // req.headers.authorization
        const form = sessionCache.get(sessionUid);

        const reqBody = {
            customerDetails: form.customerDetails,
            items: form.items,
            description: form.description,
            price: form.price
        }

        const reqString = JSON.stringify(reqBody);

        const signature = crypto
            .createHmac('sha256', form.secret)
            .update(reqString)
            .digest("hex");

        const headers = {
            headers: { authorization: "Bearer " + signature }
        }

        await new Promise((resolve) => setTimeout(resolve, form.webhookDelay));

        sessionCache.remove(sessionUid);
        const response = await axios.post(form.domainUrl, reqBody, headers)
        const res = response.data;
        console.log(res);
    }


}

export const webHookService = new WebHookService();