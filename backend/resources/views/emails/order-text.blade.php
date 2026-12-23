{{-- Plain text: nothing is escaped, since nothing here is read as HTML (review of PR #43). --}}
{!! $title !!}

{!! $lead !!}

Numărul comenzii: {!! $number !!}
{!! $whenLabel !!}: {!! $when !!}
@if ($kind !== 'cancelled')
{!! $whereLabel !!}: {!! $where !!}
@if ($recipient !== null)
Destinatar: {!! $recipient !!}
@endif
@if ($phone !== null)
Telefon: {!! $phone !!}
@endif
@endif

@foreach ($items as $item)
- {!! $item['name'] !!}: {!! $item['price'] !!}
@if ($item['options'] !== '')
  {!! $item['options'] !!}
@endif
@endforeach
@if ($kind !== 'cancelled')

{!! $totalLabel !!}: {!! $total !!}
@endif

{!! $note !!}
@if ($until !== null)
{!! $until !!}
@endif

{!! $action !!}: {!! $url !!}

{!! $shop !!}
Primești acest email pentru că ai o comandă la noi. Nu răspunde la el pentru modificări: folosește „Comenzile mele”.
