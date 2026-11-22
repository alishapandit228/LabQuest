import logging
import smtplib
from email.message import EmailMessage


def send_mail(settings,to,subject,body):
    if not settings.smtp_host or not settings.smtp_sender: return False
    message=EmailMessage();message['From']=settings.smtp_sender;message['To']=to;message['Subject']=subject;message.set_content(body)
    try:
        with smtplib.SMTP(settings.smtp_host,settings.smtp_port,timeout=10) as smtp:
            smtp.starttls()
            if settings.smtp_user:smtp.login(settings.smtp_user,settings.smtp_password.get_secret_value())
            smtp.send_message(message)
        return True
    except (OSError,smtplib.SMTPException):
        logging.getLogger(__name__).warning('Email delivery failed; sensitive details suppressed')
        return False
