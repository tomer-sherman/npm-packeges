import { CardProccesResponse } from "../controllers/payment-controller";
import { CardModel } from "../models/card";
import { ClientError } from "../models/client-error";
import { sessionCache } from "./session-cache";

class CardProcces {

    public async procces(card: CardModel, sessionUid: string): Promise<CardProccesResponse> {

        const isExist = sessionCache.check(sessionUid);
        if (!isExist) throw new ClientError(400, `Session id ${sessionUid} expired, please try again you were not charged.`)

        const form = sessionCache.get(sessionUid);

        try {
            card.validate()
        }
        catch (err: unknown) {
            return { success: false, redirectUrl: form.failureUrl }
        };

        
        return { success: true, redirectUrl: form.successUrl };
    }

    


}

export const cardProcces = new CardProcces();