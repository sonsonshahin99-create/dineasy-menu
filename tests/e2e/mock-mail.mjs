import { mock } from 'node:test';

mock.module('nodemailer', {
    defaultExport: {
        createTransport: () => ({
            async sendMail(message) {
                if (message.text.includes('Simulate email failure')) throw new Error('Mock SMTP failure');
                return {accepted: [message.to]};
            }
        })
    }
});
