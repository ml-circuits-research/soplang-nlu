// The function words of English, by class. Written by hand, here: this file is their source.
// Only words of grammar: no noun, adjective, verb of content or particular thing is named. A word may stand in
// several classes ("no" quantifies and negates, "her" is a possessive and a pronoun, "that" points and links).
// Apostrophes are written straight; the library folds a curly one before it looks a word up.
export const classes = {
  article: ['a', 'an', 'the'],
  demonstrative: ['this', 'that', 'these', 'those'],
  possessive: ['my', 'your', 'his', 'her', 'its', 'our', 'their', 'mine', 'yours', 'hers', 'ours', 'theirs', 'whose'],
  // How many of a kind are meant.
  quantifier: ['all', 'every', 'each', 'both', 'any', 'some', 'no', 'none', 'several', 'many', 'few', 'much', 'most',
    'either', 'neither', 'whole', 'entire', 'enough', 'half'],
  // Words that stand where a noun could and name nothing by themselves.
  pronoun: ['i', 'me', 'myself', 'we', 'us', 'ourselves', 'you', 'yourself', 'yourselves', 'he', 'him', 'himself',
    'she', 'her', 'herself', 'it', 'itself', 'they', 'them', 'themselves', 'one', 'ones', 'other', 'others',
    'another', 'same', 'such', 'rest'],
  indefinite: ['something', 'anything', 'nothing', 'everything', 'someone', 'somebody', 'anyone', 'anybody',
    'everyone', 'everybody', 'nobody'],
  negation: ['not', "n't", 'never', 'no', 'neither', 'nor', 'without'],
  interrogative: ['what', 'which', 'who', 'whom', 'whose', 'where', 'when', 'why', 'how']
}

// Auxiliary verbs and their forms: the form as written -> the verb it is a form of. A modal is its own verb.
export const auxiliaries = {
  be: ['be', 'am', 'is', 'are', 'was', 'were', 'been', 'being', "'m", "'re", "'s"],
  have: ['have', 'has', 'had', 'having', "'ve"],
  do: ['do', 'does', 'did', 'doing', 'done']
}
export const modals = ['will', 'would', 'shall', 'should', 'can', 'could', 'may', 'might', 'must', 'ought', "'ll", "'d"]
