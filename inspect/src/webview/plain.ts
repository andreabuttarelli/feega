export const plain = <T>(message: T): T => JSON.parse(JSON.stringify(message));
