import { PaymentFormModel } from "../models/payment-form";

class SessionCache {

    private cache = new Map<string, PaymentFormModel>();

    public store(form: PaymentFormModel): string {

        const sessionUid = crypto.randomUUID()

        const expTime = 5 * 60 * 1000;
        this.cache.set(sessionUid, form);
        setTimeout(() => this.cache.delete(sessionUid), expTime);

        return sessionUid;
    }

    public check(sessionUid: string): boolean {

        const isExist = this.cache.get(sessionUid);

        return !!isExist

    }

    public get(sessionUid: string): PaymentFormModel {

        const form = this.cache.get(sessionUid);
        return form!;
    }

    public remove(sessionUid: string): void {

        this.cache.delete(sessionUid);
    }




}

export const sessionCache = new SessionCache();