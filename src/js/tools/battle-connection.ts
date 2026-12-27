const TIMEOUT = 5000;

/** Messages to and from the battle server. The callback gets those that are no answer,
 * and nothing when the connection ends. */
export class Connection {
    private socket?: WebSocket;
    private number = 1;
    private waiting = new Map<number, (answer: any) => void>();
    isOpen = false;

    constructor(private callback: (message?: any) => void) {}

    connect() {
        return new Promise<void>((resolve) => {
            const socket = (this.socket = new WebSocket("wss://cstimer.net/ws20230409"));
            socket.onopen = () => {
                this.isOpen = true;
                resolve();
            };
            socket.onclose = socket.onerror = () => {
                if (socket == this.socket) {
                    this.isOpen = false;
                    this.callback();
                }
            };
            socket.onmessage = ({ data }) => {
                const message = JSON.parse(data);
                const answer = this.waiting.get(message.msgid);
                if (answer) {
                    this.waiting.delete(message.msgid);
                    answer(message);
                } else {
                    this.callback(message);
                }
            };
        });
    }

    send(message: object) {
        this.socket!.send(JSON.stringify(message));
    }

    /** Sends a message and waits for the answer to it, but not for long. */
    call(message: object) {
        return new Promise<any>((resolve, reject) => {
            const msgid = this.number++;
            this.waiting.set(msgid, resolve);
            this.send({ ...message, msgid });
            setTimeout(() => reject(new Error("no answer")), TIMEOUT);
        });
    }

    close() {
        if (this.isOpen) {
            this.isOpen = false;
            this.socket!.close();
        }
    }
}
