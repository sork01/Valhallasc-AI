import json,sys
L=json.load(open('list.json')); K=sys.argv[1].split(','); json.dump([l for k in K for l in L if l['name']==k],open('some.json','w'))
