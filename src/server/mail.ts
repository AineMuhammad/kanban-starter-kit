import nodemailer from "nodemailer";

export type Mail = { to: string; subject: string; text: string; html: string };

let transport: nodemailer.Transporter | null = null;

/**
 * Sends through EMAIL_SERVER when configured. Without it, mail is printed to the
 * server console so local development works with zero setup.
 */
export async function sendMail(mail: Mail): Promise<void> {
  const server = process.env.EMAIL_SERVER?.trim();
  if (!server) {
    console.info(`\n✉️  Email to ${mail.to}: ${mail.subject}\n${mail.text}\n`);
    return;
  }
  transport ??= nodemailer.createTransport(server);
  await transport.sendMail({
    from: process.env.EMAIL_FROM ?? "Kanban <no-reply@example.com>",
    ...mail,
  });
}

const escape = (value: string) =>
  value.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

/** Minimal, client-safe transactional layout with one call-to-action button. */
export function actionEmail({ heading, body, cta, url }: { heading: string; body: string; cta: string; url: string }) {
  const html = `<!doctype html><html><body style="margin:0;background:#f4f4f5;font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;color:#18181b">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:40px 16px">
<table role="presentation" width="100%" style="max-width:480px;background:#ffffff;border:1px solid #e4e4e7;border-radius:12px" cellpadding="0" cellspacing="0"><tr><td style="padding:32px">
<h1 style="margin:0 0 12px;font-size:20px;line-height:28px;font-weight:600">${escape(heading)}</h1>
<p style="margin:0 0 24px;font-size:14px;line-height:22px;color:#52525b">${escape(body)}</p>
<a href="${escape(url)}" style="display:inline-block;background:#18181b;color:#ffffff;text-decoration:none;font-size:14px;font-weight:500;padding:10px 18px;border-radius:8px">${escape(cta)}</a>
<p style="margin:24px 0 0;font-size:12px;line-height:18px;color:#a1a1aa">If the button doesn't work, paste this link into your browser:<br><span style="word-break:break-all">${escape(url)}</span></p>
</td></tr></table></td></tr></table></body></html>`;
  const text = `${heading}\n\n${body}\n\n${cta}: ${url}\n`;
  return { html, text };
}
