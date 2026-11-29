import json,sys
for p in sys.argv[1:]:
    d=json.load(open(p))
    for k,v in d.items():
        if not k.startswith('dev'): continue
        ch=v.get('challenge (accepted + rejections + variants)',{}); ju=v.get('judged (accepted + rejections)',{}); c=v.get('beam coverage',{})
        print(p.split('/')[-2],'|',k,'| ch',ch.get('top-1 accepted'),'ju',ju.get('top-1 accepted'),'pairs',ch.get('per-text pair ordering'),'| cov',c.get('coverage, same moves as the forced accepted history'),c.get('coverage, any accepted circuit (hard-key star = S*)'),'mass',c.get('beam mass on accepted histories'),'top',c.get('top circuit accepted (reader top-1; histories of one circuit summed)'),'cov/unc',c.get('challenge top-1 where covered / not covered'))
