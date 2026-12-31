import { SmtpMailService } from './smtp-mail.service.js';

describe('SmtpMailService', () => {
  const setup = () => {
    const sendMail = vi.fn().mockResolvedValue({});
    return { sendMail, mail: new SmtpMailService({ sendMail } as never, 'Amisos <onay@x.co>') };
  };

  it('bağlantıyı alıcıya, tanımlı gönderenden iletir', async () => {
    const { sendMail, mail } = setup();
    await mail.sendInvitation('bayi@x.co', 'https://b2b.x.co/davet?token=abc');
    expect(sendMail).toHaveBeenCalledWith(
      expect.objectContaining({
        from: 'Amisos <onay@x.co>',
        to: 'bayi@x.co',
        text: expect.stringContaining('https://b2b.x.co/davet?token=abc') as string,
      }),
    );
  });

  it('konudaki satır sonları temizlenir (başlık enjeksiyonu)', async () => {
    const { sendMail, mail } = setup();
    await mail.sendNewApplication('admin@x.co', 'Firma\r\nBcc: kotu@x.co');
    expect((sendMail.mock.calls[0][0] as { subject: string }).subject).toBe('Yeni bayi başvurusu: Firma Bcc: kotu@x.co');
  });

  it('gönderim hatası yutulmaz (kuyruk yeniden denesin)', async () => {
    const mail = new SmtpMailService({ sendMail: vi.fn().mockRejectedValue(new Error('smtp down')) } as never, 'a@x.co');
    await expect(mail.sendRejection('b@x.co')).rejects.toThrow('smtp down');
  });
});
