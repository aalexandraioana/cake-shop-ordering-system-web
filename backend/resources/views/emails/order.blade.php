{{-- The customer's email about an order (D-013, mock DS-cake-email). Inline styles, fixed light colours from the
     tokens and system fonts: many email clients ignore <style>, dark mode and web fonts. --}}
@php
    $label = 'font:600 11px/1.4 Helvetica,Arial,sans-serif;letter-spacing:.18em;text-transform:uppercase;color:#5E6A5B;';
    $value = 'font:18px/1.4 Georgia,\'Times New Roman\',serif;color:#2A3329;';
    $muted = 'font:italic 16px/1.5 Georgia,serif;color:#5E6A5B;';
@endphp
<!DOCTYPE html>
<html lang="ro">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{{ $title }}</title>
</head>
<body style="margin:0;padding:0;background:#F6F1E7;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F6F1E7;">
<tr><td align="center" style="padding:24px 12px 40px;">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" style="width:100%;max-width:600px;background:#FFFCF5;border:1px solid #E3D9C6;">

  <tr><td align="center" style="padding:32px 24px 8px;">
    <div style="font:italic 26px/1.2 Georgia,'Times New Roman',serif;color:#84652A;">Cofetăria Doi Frați</div>
    <div style="padding-top:10px;{{ $label }}">Comenzi cofetărie</div>
  </td></tr>
  <tr><td align="center" style="padding:16px 24px 0;">
    <table role="presentation" cellpadding="0" cellspacing="0"><tr>
      <td width="56" style="border-top:1px solid #B8955A;font-size:0;line-height:0;">&nbsp;</td>
      <td style="padding:0 10px;font:10px/1 Georgia,serif;color:#B8955A;">&#9670;</td>
      <td width="56" style="border-top:1px solid #B8955A;font-size:0;line-height:0;">&nbsp;</td>
    </tr></table>
  </td></tr>

  <tr><td style="padding:28px 32px 8px;">
    <h1 style="margin:0;font:500 28px/1.2 Georgia,'Times New Roman',serif;letter-spacing:.06em;text-transform:uppercase;color:#2A3329;">{{ $title }}</h1>
    <p style="margin:12px 0 0;font:19px/1.5 Georgia,'Times New Roman',serif;color:#2A3329;">{{ $lead }}</p>
  </td></tr>

  <tr><td style="padding:20px 32px 0;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-top:1px solid #E3D9C6;">
      <tr><td width="38%" style="padding:12px 0 6px;{{ $label }}">Numărul comenzii</td><td style="padding:12px 0 6px;{{ $value }}">{{ $number }}</td></tr>
      <tr><td style="padding:6px 0;{{ $label }}">{{ $whenLabel }}</td><td style="padding:6px 0;{{ $value }}">{{ $when }}</td></tr>
      @if (! $cancelled)
      <tr><td style="padding:6px 0;{{ $label }}">{{ $whereLabel }}</td><td style="padding:6px 0;{{ $value }}">{{ $where }}</td></tr>
      @if ($recipient !== null)
      <tr><td style="padding:6px 0;{{ $label }}">Destinatar</td><td style="padding:6px 0;{{ $value }}">{{ $recipient }}</td></tr>
      @endif
      @if ($phone !== null)
      <tr><td style="padding:6px 0 14px;{{ $label }}">Telefon</td><td style="padding:6px 0 14px;{{ $value }}">{{ $phone }}</td></tr>
      @endif
      @else
      <tr><td colspan="2" style="padding:0 0 14px;font-size:0;line-height:0;">&nbsp;</td></tr>
      @endif
    </table>
  </td></tr>

  <tr><td style="padding:4px 32px 0;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#D7E6C3;">
      @foreach ($items as $item)
      <tr><td style="padding:{{ $loop->first ? 12 : 6 }}px 16px {{ $item['options'] === '' && $loop->last ? 12 : 6 }}px;{{ $value }}" lang="ro">{{ $item['name'] }}</td>
          <td align="right" style="padding:{{ $loop->first ? 12 : 6 }}px 16px {{ $item['options'] === '' && $loop->last ? 12 : 6 }}px;font:italic 18px/1.4 Georgia,serif;color:#2A3329;white-space:nowrap;">{{ $item['price'] }}</td></tr>
      @if ($item['options'] !== '')
      <tr><td colspan="2" style="padding:0 16px {{ $loop->last ? 12 : 6 }}px;font:italic 15px/1.4 Georgia,serif;color:#2A3329;">{{ $item['options'] }}</td></tr>
      @endif
      @endforeach
    </table>
  </td></tr>

  @if (! $cancelled)
  <tr><td style="padding:16px 32px 0;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-bottom:1px solid #E3D9C6;">
      <tr><td style="padding:8px 0 16px;font:600 11px/1.4 Helvetica,Arial,sans-serif;letter-spacing:.18em;text-transform:uppercase;color:#2A3329;">{{ $totalLabel }}</td>
          <td align="right" style="padding:8px 0 16px;font:italic 26px/1.2 Georgia,serif;color:#84652A;white-space:nowrap;">{{ $total }}</td></tr>
    </table>
  </td></tr>
  @endif

  <tr><td style="padding:16px 32px 0;">
    <p style="margin:0;{{ $muted }}">{{ $note }}</p>
    @if ($until !== null)
    <p style="margin:10px 0 0;{{ $muted }}@if ($deadline)color:#2A3329;@endif">{{ $until }}</p>
    @endif
  </td></tr>

  <tr><td style="padding:28px 32px 8px;">
    <table role="presentation" cellpadding="0" cellspacing="0" width="100%"><tr>
      <td align="center" style="background:#4E6A4C;">
        <a href="{{ $url }}" style="display:block;padding:16px 24px;font:600 12px/1 Helvetica,Arial,sans-serif;letter-spacing:.18em;text-transform:uppercase;color:#FFFCF5;text-decoration:none;">{{ $action }}</a>
      </td>
    </tr></table>
  </td></tr>

  <tr><td style="padding:24px 32px 32px;">
    <p style="margin:0;font:15px/1.5 Georgia,serif;color:#5E6A5B;">{{ $shop }}</p>
    <p style="margin:6px 0 0;font:15px/1.5 Georgia,serif;color:#5E6A5B;">Primești acest email pentru că ai o comandă la noi. Nu răspunde la el pentru modificări: folosește „Comenzile mele”.</p>
  </td></tr>

</table>
</td></tr>
</table>
</body>
</html>
