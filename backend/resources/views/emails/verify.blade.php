{{-- The link that confirms a customer's address (D-021, plan 10b, mock DS-cake-email ?state=verify). The same layout
     as emails/order.blade.php: inline styles, fixed light colours, system fonts. --}}
@php
    $muted = 'font:italic 16px/1.5 Georgia,serif;color:#5E6A5B;';
@endphp
<!DOCTYPE html>
<html lang="ro">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Confirmă adresa</title>
</head>
<body style="margin:0;padding:0;background:#F6F1E7;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F6F1E7;">
<tr><td align="center" style="padding:24px 12px 40px;">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" style="width:100%;max-width:600px;background:#FFFCF5;border:1px solid #E3D9C6;">

  <tr><td align="center" style="padding:32px 24px 8px;">
    <div style="font:italic 26px/1.2 Georgia,'Times New Roman',serif;color:#84652A;">Cofetăria Doi Frați</div>
    <div style="padding-top:10px;font:600 11px/1.4 Helvetica,Arial,sans-serif;letter-spacing:.18em;text-transform:uppercase;color:#5E6A5B;">Comenzi cofetărie</div>
  </td></tr>
  <tr><td align="center" style="padding:16px 24px 0;">
    <table role="presentation" cellpadding="0" cellspacing="0"><tr>
      <td width="56" style="border-top:1px solid #B8955A;font-size:0;line-height:0;">&nbsp;</td>
      <td style="padding:0 10px;font:10px/1 Georgia,serif;color:#B8955A;">&#9670;</td>
      <td width="56" style="border-top:1px solid #B8955A;font-size:0;line-height:0;">&nbsp;</td>
    </tr></table>
  </td></tr>

  <tr><td style="padding:28px 32px 8px;">
    <h1 style="margin:0;font:500 28px/1.2 Georgia,'Times New Roman',serif;letter-spacing:.06em;text-transform:uppercase;color:#2A3329;">Confirmă adresa</h1>
    <p style="margin:12px 0 0;font:19px/1.5 Georgia,'Times New Roman',serif;color:#2A3329;">Bună! Ți-ai făcut cont la Cofetăria Doi Frați. Apasă butonul de mai jos ca să confirmi că adresa e a ta; după aceea poți trimite comenzi.</p>
  </td></tr>

  <tr><td style="padding:16px 32px 0;">
    <p style="margin:0;{{ $muted }}">Linkul e valabil 24 de ore. Dacă nu tu ți-ai făcut contul, ignoră acest email: fără confirmare nu se poate comanda nimic.</p>
  </td></tr>

  <tr><td style="padding:28px 32px 8px;">
    <table role="presentation" cellpadding="0" cellspacing="0" width="100%"><tr>
      <td align="center" style="background:#4E6A4C;">
        <a href="{{ $link }}" style="display:block;padding:16px 24px;font:600 12px/1 Helvetica,Arial,sans-serif;letter-spacing:.18em;text-transform:uppercase;color:#FFFCF5;text-decoration:none;">Confirmă adresa</a>
      </td>
    </tr></table>
    <p style="margin:16px 0 0;font:15px/1.5 Georgia,serif;color:#5E6A5B;word-break:break-all;">Sau copiază linkul: {{ $link }}</p>
  </td></tr>

  <tr><td style="padding:24px 32px 32px;">
    <p style="margin:0;font:15px/1.5 Georgia,serif;color:#5E6A5B;">Cofetăria Doi Frați · Strada Octav Doicescu nr. 2, Cisnădie</p>
    <p style="margin:6px 0 0;font:15px/1.5 Georgia,serif;color:#5E6A5B;">Primești acest email pentru că cineva și-a făcut cont cu această adresă la Cofetăria Doi Frați.</p>
  </td></tr>

</table>
</td></tr>
</table>
</body>
</html>
