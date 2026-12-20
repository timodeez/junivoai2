// Costs describe the package. A generated opening also depends on language.
export function offerDraft(state, code, language) {
  const key = code + '/' + language;
  const scenario = state.scenarios?.[code];
  const draft = state.drafts?.[key];
  return {
    key,
    cost: scenario?.cost ?? '',
    margin: scenario?.margin ?? '30',
    intro: draft?.intro ?? '',
    original: draft?.original ?? false,
    warning: draft?.warning ?? '',
  };
}

export function offerReducer(state, action) {
  const {type, code, key} = action;
  if (type === 'select') return {...state, code};
  if (type === 'language') return {...state, language:action.language};
  if (type === 'scenario') {
    const next = {...state.scenarios?.[code], [action.field]:action.value};
    return {...state, scenarios:{...state.scenarios, [code]:next}};
  }

  // A response may arrive after the user switches language, offer or section.
  // Only the request's original draft should receive the result.
  const draft = state.drafts?.[key];
  const update = (patch, pending=state.pending) => ({
    ...state, pending, drafts:{...state.drafts, [key]:{...draft,...patch}},
  });
  switch (type) {
    case 'start': return state.pending ? state : update({warning:''}, key);
    case 'success': return state.pending === key ? update({intro:action.intro, original:false, warning:''}, null) : state;
    case 'failure': return state.pending === key ? update({warning:action.warning}, null) : state;
    case 'toggle': return draft?.intro ? update({original:!draft.original}) : state;
    default: return state;
  }
}
