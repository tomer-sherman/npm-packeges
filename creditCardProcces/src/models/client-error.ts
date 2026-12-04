export class ClientError extends Error {

    public status: number;

    public constructor(status: number, message: string) {
        super(message);
        this.status = status;
        this.name = "ClientError";
    }

}
