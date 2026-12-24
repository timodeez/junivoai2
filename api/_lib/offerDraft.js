// Only the public product name and selected language can reach OpenAI.
// All pricing, package terms and calls to action remain in the local template.
export async function writeIntro({name, kind='clinic', language, key, fetchImpl}) {
  const result = await fetchImpl('https://api.openai.com/v1/responses', {
    method:'POST', redirect:'error', signal:AbortSignal.timeout(12500),
    headers:{'Content-Type':'application/json',Authorization:'Bearer '+key},
    body:JSON.stringify({
      model:'gpt-5.4-mini', store:false, max_output_tokens:100,
      instructions:'Write one friendly short opening sentence for a '+kind+' social post in the requested language. Invite interest in the named package. No advice, promises, medical claims, physical traits, prices, numbers, dates, promotions, urgency, emojis, hashtags, links, formatting, or calls to action. Return only the sentence, under 115 characters.',
      input:JSON.stringify({product:name,language:language==='ko'?'Korean':'English'}),
    }),
  });
  if (!result.ok) throw Error('draft');
  const data = await result.json();
  const intro = data.output?.find(i=>i.type==='message')?.content?.find(i=>i.type==='output_text')?.text?.trim();
  if (data.status!=='completed' || !intro || intro.length>140 || /[\d$%#@\n]|https?:|www\./i.test(intro) ||
      (language==='ko') !== /[가-힣]/.test(intro)) throw Error('draft');
  return intro;
}

// Reserve before sending. A failed provider call still uses one attempt.
export async function reserveDraft(db, now, {quota='draft-quota', timeZone='America/Los_Angeles'}={}) {
  const {data,etag} = await db.read(quota);
  const today = new Intl.DateTimeFormat('sv-SE',{timeZone}).format(now);
  const count = data?.day===today ? data.count : 0;
  if (count>=20 || (data && now-data.at<30000)) return false;
  await db.write(quota,{day:today,at:now,count:count+1},etag);
  return true;
}
