/**
 * 20 道家常菜的离线菜谱。
 * 每道菜都包含结构化的食材、步骤和小贴士，既作为首次启动的示例菜库，
 * 也作为按菜名查做法时的第一优先级来源（不联网、速度最快）。
 */

export const BUILTIN_RECIPES = [
  {
    key: 'fanqie-chaodan',
    name: '番茄炒蛋',
    aliases: ['西红柿炒鸡蛋', '番茄炒鸡蛋', '西红柿炒蛋', '西红柿炒蛋'],
    category: '素菜',
    timeMin: 15,
    difficulty: '简单',
    summary: '酸甜开胃、十分钟就能上桌的国民家常菜。',
    ingredients: [
      { name: '番茄', amount: '2个（约400克）' },
      { name: '鸡蛋', amount: '3个' },
      { name: '小葱', amount: '1根' },
      { name: '盐', amount: '2克' },
      { name: '白糖', amount: '3克' },
      { name: '食用油', amount: '20毫升' },
    ],
    steps: [
      '番茄洗净切滚刀块，小葱切成葱花；鸡蛋加一小撮盐打散。',
      '锅烧热倒入一半食用油，倒入蛋液，待底部凝固后用筷子快速划散，八成熟就盛出。',
      '原锅补上剩下的油，下番茄块中火翻炒 1–2 分钟，用锅铲轻压出汁，加白糖和盐。',
      '倒回鸡蛋，大火快速翻炒 20 秒，让蛋块裹上茄汁，撒葱花即可出锅。',
    ],
    tips: [
      '想汤汁更浓，可以把一半番茄切小块先炒出沙。',
      '鸡蛋不要炒老，回锅翻匀就关火，口感才嫩。',
    ],
  },
  {
    key: 'gongbao-jiding',
    name: '宫保鸡丁',
    aliases: ['宫爆鸡丁'],
    category: '荤菜',
    timeMin: 25,
    difficulty: '适中',
    summary: '鸡丁滑嫩、花生酥脆，酸甜微辣的经典下饭菜。',
    ingredients: [
      { name: '鸡腿肉', amount: '300克' },
      { name: '花生米', amount: '60克' },
      { name: '黄瓜', amount: '半根' },
      { name: '干辣椒', amount: '8个' },
      { name: '花椒', amount: '1小把' },
      { name: '葱白', amount: '2段' },
      { name: '生姜', amount: '3片' },
      { name: '大蒜', amount: '2瓣' },
      { name: '生抽', amount: '2汤匙' },
      { name: '香醋', amount: '2汤匙' },
      { name: '白糖', amount: '1.5汤匙' },
      { name: '料酒', amount: '1汤匙' },
      { name: '淀粉', amount: '2茶匙' },
      { name: '清水', amount: '3汤匙' },
      { name: '食用油', amount: '适量' },
    ],
    steps: [
      '鸡腿肉去骨切 1.5 厘米见方的丁，加料酒、少许生抽和半茶匙淀粉抓匀，腌 10 分钟；黄瓜切丁，葱白切小段，大蒜和生姜切片。',
      '调宫保汁：把剩下的生抽、香醋、白糖、淀粉和清水搅匀备用。',
      '冷锅冷油下花生米，小火炒到微黄酥脆，盛出放凉。',
      '锅留底油，中小火爆香干辣椒和花椒，再下鸡丁快速滑炒至变色。',
      '加入葱姜蒜和黄瓜丁翻炒 30 秒，倒入宫保汁，大火收至浓亮。',
      '关火拌入花生米，趁热装盘。',
    ],
    tips: [
      '花生米最后放才脆；喜欢荔枝口的可以略微多加一点糖。',
      '鸡腿肉比鸡胸肉更嫩，去骨时把筋膜去掉口感更好。',
    ],
  },
  {
    key: 'hongshao-rou',
    name: '红烧肉',
    aliases: ['家常红烧肉', '红烧五花肉'],
    category: '荤菜',
    timeMin: 80,
    difficulty: '适中',
    summary: '色泽红亮、肥而不腻，一锅炖出满满的家的味道。',
    ingredients: [
      { name: '五花肉', amount: '600克' },
      { name: '冰糖', amount: '25克' },
      { name: '生姜', amount: '4片' },
      { name: '小葱', amount: '2根' },
      { name: '八角', amount: '2个' },
      { name: '桂皮', amount: '1小段' },
      { name: '生抽', amount: '2汤匙' },
      { name: '老抽', amount: '1汤匙' },
      { name: '料酒', amount: '2汤匙' },
      { name: '热水', amount: '适量' },
    ],
    steps: [
      '五花肉切 2.5 厘米见方的块，冷水下锅，加姜片和一半料酒焯水，煮开撇去浮沫后捞出沥干。',
      '锅中放少许油和冰糖，小火炒至冰糖融化、变成枣红色并冒小泡，立刻下五花肉翻炒上色。',
      '加入葱段、姜片、八角、桂皮炒香，淋入剩下的料酒、生抽和老抽翻匀。',
      '倒入没过肉块的热水，大火煮开后转小火，盖盖焖 50 分钟。',
      '开盖转大火收汁，不停翻动至汤汁浓稠、均匀挂在肉上，撒葱花出锅。',
    ],
    tips: [
      '炖肉全程用热水，冷水会让肉质变紧。',
      '炒糖色一定要小火，颜色到枣红就马上下肉，过火会发苦。',
    ],
  },
  {
    key: 'qingzheng-luyu',
    name: '清蒸鲈鱼',
    aliases: ['清蒸鱼', '蒸鲈鱼'],
    category: '荤菜',
    timeMin: 25,
    difficulty: '简单',
    summary: '大火短蒸锁住鲜嫩，葱油一浇，鲜味就出来了。',
    ingredients: [
      { name: '鲈鱼', amount: '1条（约600克）' },
      { name: '生姜', amount: '1块' },
      { name: '小葱', amount: '3根' },
      { name: '红椒', amount: '半个' },
      { name: '蒸鱼豉油', amount: '2汤匙' },
      { name: '料酒', amount: '1汤匙' },
      { name: '食用油', amount: '2汤匙' },
      { name: '盐', amount: '少许' },
    ],
    steps: [
      '鲈鱼处理干净，擦干水分，在鱼身两侧各划两刀，抹少许盐和料酒，鱼腹塞姜片和葱段，腌 10 分钟。',
      '盘底垫几段葱姜，把鱼放上去；蒸锅水烧开后放入，大火蒸 8 分钟，关火再焖 2 分钟。',
      '取出后倒掉盘里的腥水，拿掉旧葱姜，铺上新鲜的葱丝、姜丝和红椒丝。',
      '沿盘边淋入蒸鱼豉油，另起锅把油烧到微微冒烟，趁热浇在葱丝上激出香味。',
    ],
    tips: [
      '600 克左右的鱼蒸 8 分钟足够，鱼眼发白、鱼肉刚能脱骨就关火。',
      '一定要等水烧开后再放鱼，大火蒸出来才嫩。',
    ],
  },
  {
    key: 'suanrong-xilanhua',
    name: '蒜蓉西兰花',
    aliases: ['清炒西兰花', '蒜蓉西蓝花', '蒜香西兰花'],
    category: '素菜',
    timeMin: 15,
    difficulty: '简单',
    summary: '翠绿爽脆、蒜香十足，给餐桌添一盘清爽。',
    ingredients: [
      { name: '西兰花', amount: '1颗（约400克）' },
      { name: '大蒜', amount: '5瓣' },
      { name: '盐', amount: '2克' },
      { name: '蚝油', amount: '1茶匙（可选）' },
      { name: '食用油', amount: '15毫升' },
      { name: '熟白芝麻', amount: '少许' },
    ],
    steps: [
      '西兰花掰成小朵，用淡盐水泡 10 分钟后洗净；大蒜切末。',
      '锅中水烧开，加少许盐和几滴油，下西兰花焯 45–60 秒，捞出过凉水后沥干。',
      '热锅倒油，小火把蒜末炒出香味，注意不要炒焦。',
      '转大火倒入西兰花翻炒 30 秒，加入盐和蚝油调味，出锅前撒上熟白芝麻。',
    ],
    tips: [
      '焯水时间别长，颜色翠绿、口感脆嫩最好。',
      '捞出过一下凉水，能保持翠绿不发黄。',
    ],
  },
  {
    key: 'qingjiao-tudousi',
    name: '青椒土豆丝',
    aliases: ['酸辣土豆丝', '炒土豆丝', '清炒土豆丝'],
    category: '素菜',
    timeMin: 15,
    difficulty: '简单',
    summary: '酸香爽脆，成本不高却总是最先光盘的那一盘。',
    ingredients: [
      { name: '土豆', amount: '2个（约400克）' },
      { name: '青椒', amount: '1个' },
      { name: '干辣椒', amount: '3个' },
      { name: '大蒜', amount: '2瓣' },
      { name: '白醋', amount: '1汤匙' },
      { name: '盐', amount: '3克' },
      { name: '食用油', amount: '20毫升' },
    ],
    steps: [
      '土豆去皮切细丝，放入清水中淘洗两遍去掉淀粉，再泡 5 分钟后捞出沥干；青椒切丝，大蒜切片。',
      '锅烧热倒油，下干辣椒和蒜片小火炒香。',
      '转大火倒入土豆丝，快速翻炒 1 分钟，沿锅边淋入白醋。',
      '加入青椒丝和盐继续翻炒 1 分钟，土豆丝断生即可出锅。',
    ],
    tips: [
      '土豆丝泡水去淀粉才会爽脆。',
      '想酸辣味更足，可以在出锅前再补半汤匙白醋。',
    ],
  },
  {
    key: 'zicai-danhuatang',
    name: '紫菜蛋花汤',
    aliases: ['紫菜汤', '蛋花汤', '紫菜鸡蛋汤'],
    category: '汤羹',
    timeMin: 10,
    difficulty: '简单',
    summary: '十分钟就能煮好的一碗热汤，蛋花细嫩、紫菜鲜香。',
    ingredients: [
      { name: '干紫菜', amount: '1小把（约8克）' },
      { name: '鸡蛋', amount: '2个' },
      { name: '虾皮', amount: '1小把' },
      { name: '小葱', amount: '1根' },
      { name: '白胡椒粉', amount: '少许' },
      { name: '香油', amount: '几滴' },
      { name: '盐', amount: '3克' },
      { name: '清水', amount: '800毫升' },
    ],
    steps: [
      '紫菜撕成小片，鸡蛋打散，小葱切葱花，虾皮冲洗一下。',
      '锅中加清水烧开，放入虾皮和紫菜煮 1 分钟。',
      '转小火，用筷子引流把蛋液细细淋入锅中，等蛋花浮起再轻推两下。',
      '加入盐和白胡椒粉调味，关火滴几滴香油，撒葱花即可。',
    ],
    tips: [
      '淋蛋液时火要小、水要微沸，蛋花才细嫩。',
      '紫菜本身带咸味，盐先少放再尝。',
    ],
  },
  {
    key: 'donggua-paigutang',
    name: '冬瓜排骨汤',
    aliases: ['冬瓜汤', '排骨汤', '冬瓜排骨'],
    category: '汤羹',
    timeMin: 70,
    difficulty: '适中',
    summary: '汤清味鲜，冬瓜炖到透亮软糯，喝一口从胃里暖起来。',
    ingredients: [
      { name: '排骨', amount: '500克' },
      { name: '冬瓜', amount: '400克' },
      { name: '生姜', amount: '4片' },
      { name: '小葱', amount: '2根' },
      { name: '料酒', amount: '1汤匙' },
      { name: '白胡椒粉', amount: '少许' },
      { name: '盐', amount: '适量' },
      { name: '清水', amount: '1500毫升' },
    ],
    steps: [
      '排骨斩块，冷水浸泡 20 分钟去血水，再冷水下锅，加姜片和料酒焯水，捞出洗净浮沫。',
      '把排骨、姜片和足量清水放入砂锅，大火烧开后转小火炖 40 分钟。',
      '冬瓜去皮去瓤切厚块，放入锅中继续炖 15 分钟，至冬瓜透明软糯。',
      '加入盐和白胡椒粉调味，撒葱花即可。',
    ],
    tips: [
      '冬瓜后放才不会炖化。',
      '想让汤更清亮，焯水后用温水冲洗排骨。',
    ],
  },
  {
    key: 'congyou-banmian',
    name: '葱油拌面',
    aliases: ['葱油面'],
    category: '主食',
    timeMin: 20,
    difficulty: '简单',
    summary: '葱段小火慢炸出一碗琥珀色的香，拌面就足够好吃。',
    ingredients: [
      { name: '细面条', amount: '200克' },
      { name: '小葱', amount: '1大把（约100克）' },
      { name: '生抽', amount: '2汤匙' },
      { name: '老抽', amount: '1茶匙' },
      { name: '白糖', amount: '1汤匙' },
      { name: '食用油', amount: '60毫升' },
    ],
    steps: [
      '小葱洗净擦干，把葱白和葱绿分开切段。',
      '冷锅倒油，先下葱白小火慢炸，再下葱绿，炸到葱段焦黄酥脆后挑出葱段，留下葱油。',
      '关火稍微降温，加入生抽、老抽和白糖，再开小火煮到糖融化、微微冒泡即可。',
      '另起锅把面条煮熟，捞出沥干，趁热淋上葱油酱汁，拌匀后放上炸香的葱段。',
    ],
    tips: [
      '全程小火慢炸，葱才香而不苦。',
      '面条煮好不要过冷水，趁热拌更容易吸味。',
    ],
  },
  {
    key: 'yangzhou-chaofan',
    name: '扬州炒饭',
    aliases: ['扬州蛋炒饭', '什锦炒饭'],
    category: '主食',
    timeMin: 20,
    difficulty: '适中',
    summary: '粒粒分明的米饭裹着蛋香，配上虾仁和时蔬，一碗就很满足。',
    ingredients: [
      { name: '隔夜米饭', amount: '400克' },
      { name: '鸡蛋', amount: '3个' },
      { name: '虾仁', amount: '80克' },
      { name: '火腿', amount: '60克' },
      { name: '青豆', amount: '50克' },
      { name: '胡萝卜', amount: '半根' },
      { name: '玉米粒', amount: '50克' },
      { name: '小葱', amount: '2根' },
      { name: '盐', amount: '4克' },
      { name: '白胡椒粉', amount: '少许' },
      { name: '食用油', amount: '25毫升' },
    ],
    steps: [
      '米饭提前打散；虾仁去虾线切小丁，火腿和胡萝卜切丁；青豆、玉米粒和胡萝卜丁焯水 1 分钟后沥干。',
      '鸡蛋打散加少许盐；热锅多放一点油，倒入蛋液快速炒成细碎蛋粒，盛出备用。',
      '原锅下虾仁炒至变色，加入火腿丁和焯好的蔬菜丁翻炒 1 分钟。',
      '倒入米饭，大火不停翻炒至粒粒分明，再加入鸡蛋碎、盐和白胡椒粉。',
      '撒葱花翻炒均匀，出锅前尝一下咸淡即可。',
    ],
    tips: [
      '用隔夜饭并提前打散，炒出来才粒粒分明。',
      '配菜先焯水，能减少下锅后出水。',
    ],
  },
  {
    key: 'liangban-huanggua',
    name: '凉拌黄瓜',
    aliases: ['拍黄瓜', '蒜泥黄瓜', '凉拌青瓜'],
    category: '凉菜',
    timeMin: 10,
    difficulty: '简单',
    summary: '一拍一拌，清脆爽口，配什么主菜都合适。',
    ingredients: [
      { name: '黄瓜', amount: '2根' },
      { name: '大蒜', amount: '4瓣' },
      { name: '香菜', amount: '1小把' },
      { name: '小米辣', amount: '1个（可选）' },
      { name: '生抽', amount: '1.5汤匙' },
      { name: '香醋', amount: '1.5汤匙' },
      { name: '白糖', amount: '1茶匙' },
      { name: '香油', amount: '1茶匙' },
      { name: '盐', amount: '少许' },
      { name: '熟白芝麻', amount: '少许' },
    ],
    steps: [
      '黄瓜洗净，用刀背拍裂后切成小段，放入碗中加少许盐拌匀，静置 5 分钟。',
      '大蒜切末，香菜切段，小米辣切圈。',
      '把黄瓜腌出的水倒掉，加入蒜末、小米辣、生抽、香醋、白糖和香油拌匀。',
      '撒上香菜和熟白芝麻，冷藏 10 分钟风味更佳，也可以直接吃。',
    ],
    tips: [
      '先拍再切更容易入味。',
      '腌出的水要倒掉，否则拌好后味道会变淡。',
    ],
  },
  {
    key: 'mapo-doufu',
    name: '麻婆豆腐',
    aliases: ['家常麻婆豆腐'],
    category: '荤菜',
    timeMin: 25,
    difficulty: '适中',
    summary: '麻辣鲜香、豆腐嫩滑，汤汁拌饭能多吃一碗。',
    ingredients: [
      { name: '嫩豆腐', amount: '1盒（约400克）' },
      { name: '猪肉末', amount: '100克' },
      { name: '郫县豆瓣酱', amount: '1.5汤匙' },
      { name: '豆豉', amount: '1茶匙' },
      { name: '姜蒜末', amount: '各1汤匙' },
      { name: '花椒粉', amount: '1茶匙' },
      { name: '辣椒粉', amount: '1茶匙' },
      { name: '生抽', amount: '1汤匙' },
      { name: '水淀粉', amount: '3汤匙' },
      { name: '小葱', amount: '2根' },
      { name: '食用油', amount: '20毫升' },
      { name: '清水', amount: '200毫升' },
    ],
    steps: [
      '豆腐切 2 厘米小块，放入加了少许盐的开水中浸 2 分钟，轻轻捞出备用。',
      '热锅倒油，下猪肉末炒散至变色微干，加入豆瓣酱、豆豉、姜蒜末和辣椒粉，小火炒出红油。',
      '加入生抽和清水煮开，轻放豆腐块，小火煮 3 分钟，用勺背轻推让豆腐入味。',
      '分两次淋入水淀粉，每次都轻推均匀，煮至汤汁浓稠裹住豆腐。',
      '关火撒花椒粉和葱花，趁热盛出。',
    ],
    tips: [
      '豆腐先用淡盐水浸一下不易碎。',
      '水淀粉分次加，汤汁才透亮浓稠；花椒粉最后撒，香气最足。',
    ],
  },
  {
    key: 'kele-jichi',
    name: '可乐鸡翅',
    aliases: ['可乐翅中', '红烧鸡翅'],
    category: '荤菜',
    timeMin: 30,
    difficulty: '简单',
    summary: '不用炒糖色，一罐可乐就能做出咸甜油亮的鸡翅。',
    ingredients: [
      { name: '鸡中翅', amount: '10个' },
      { name: '可乐', amount: '330毫升' },
      { name: '生姜', amount: '3片' },
      { name: '料酒', amount: '1汤匙' },
      { name: '生抽', amount: '2汤匙' },
      { name: '老抽', amount: '1茶匙' },
      { name: '小葱', amount: '1根' },
      { name: '熟白芝麻', amount: '少许' },
      { name: '食用油', amount: '少许' },
    ],
    steps: [
      '鸡翅两面各划两刀，冷水下锅加姜片和料酒焯水 2 分钟，捞出洗净沥干。',
      '锅中少油，鸡翅平铺，中小火煎至两面微黄。',
      '倒入可乐、生抽、老抽，放入葱段，大火煮开后转中小火焖 12–15 分钟。',
      '开盖转大火收汁，不停翻面让鸡翅裹满酱汁，撒熟白芝麻和葱花出锅。',
    ],
    tips: [
      '用普通含糖可乐，无糖可乐收不出浓亮酱汁。',
      '收汁时要看着锅，最后很容易糊。',
    ],
  },
  {
    key: 'yuxiang-rousi',
    name: '鱼香肉丝',
    aliases: ['鱼香肉丝家常版'],
    category: '荤菜',
    timeMin: 25,
    difficulty: '适中',
    summary: '没有鱼却有鱼香，咸甜酸辣都在这一盘里。',
    ingredients: [
      { name: '猪里脊', amount: '250克' },
      { name: '胡萝卜', amount: '半根' },
      { name: '青椒', amount: '1个' },
      { name: '木耳', amount: '5朵' },
      { name: '郫县豆瓣酱', amount: '1汤匙' },
      { name: '葱姜蒜末', amount: '各适量' },
      { name: '淀粉', amount: '1汤匙' },
      { name: '料酒', amount: '1汤匙' },
      { name: '生抽', amount: '1汤匙' },
      { name: '香醋', amount: '2汤匙' },
      { name: '白糖', amount: '1.5汤匙' },
      { name: '食用油', amount: '25毫升' },
      { name: '清水', amount: '3汤匙' },
    ],
    steps: [
      '里脊切细丝，加料酒、少许生抽和半份淀粉抓匀；胡萝卜、青椒、木耳切丝。',
      '调鱼香汁：把剩下的生抽、香醋、白糖、淀粉和清水搅拌均匀。',
      '热锅倒油，下肉丝滑炒至变色盛出。',
      '原锅下郫县豆瓣酱和葱姜蒜末炒出红油，倒入配菜丝大火翻炒 1 分钟。',
      '倒回肉丝，淋入鱼香汁，大火翻炒至汤汁浓稠裹匀即可。',
    ],
    tips: [
      '鱼香汁的糖醋比例约为 1:1.3，可以按口味调整。',
      '木耳用冷水泡发，口感更脆。',
    ],
  },
  {
    key: 'suanlatang',
    name: '酸辣汤',
    aliases: ['家常酸辣汤'],
    category: '汤羹',
    timeMin: 20,
    difficulty: '适中',
    summary: '酸香开胃、胡椒暖身，一碗下去额头微微冒汗。',
    ingredients: [
      { name: '嫩豆腐', amount: '150克' },
      { name: '鸭血', amount: '100克（可选）' },
      { name: '木耳', amount: '5朵' },
      { name: '金针菇', amount: '1小把' },
      { name: '鸡蛋', amount: '1个' },
      { name: '香醋', amount: '2汤匙' },
      { name: '白胡椒粉', amount: '1茶匙' },
      { name: '生抽', amount: '1汤匙' },
      { name: '盐', amount: '3克' },
      { name: '水淀粉', amount: '3汤匙' },
      { name: '香油', amount: '几滴' },
      { name: '小葱', amount: '1根' },
      { name: '清水', amount: '900毫升' },
    ],
    steps: [
      '豆腐、鸭血切细条，木耳泡发切丝，金针菇去根撕开，鸡蛋打散，小葱切花。',
      '锅中加清水烧开，放入木耳、金针菇、豆腐和鸭血煮 2 分钟。',
      '加入生抽、盐和白胡椒粉调味，用水淀粉勾芡至汤汁略稠。',
      '转小火淋入蛋液，形成蛋花后关火，加入香醋和香油，撒葱花。',
    ],
    tips: [
      '醋要关火后再放，酸香才不会挥发。',
      '白胡椒粉是酸辣汤的辣味来源，可以按口味增减。',
    ],
  },
  {
    key: 'di-sanxian',
    name: '地三鲜',
    aliases: ['东北地三鲜'],
    category: '素菜',
    timeMin: 25,
    difficulty: '适中',
    summary: '茄子软糯、土豆焦香、青椒清甜，三样家常菜也能很下饭。',
    ingredients: [
      { name: '长茄子', amount: '1根' },
      { name: '土豆', amount: '1个' },
      { name: '青椒', amount: '2个' },
      { name: '大蒜', amount: '3瓣' },
      { name: '生抽', amount: '2汤匙' },
      { name: '蚝油', amount: '1汤匙' },
      { name: '白糖', amount: '1茶匙' },
      { name: '淀粉', amount: '适量' },
      { name: '食用油', amount: '适量' },
      { name: '清水', amount: '半碗' },
    ],
    steps: [
      '茄子切滚刀块，撒少许淀粉抓匀；土豆切滚刀块，青椒切块，大蒜切末。',
      '锅中倒稍多的油，先下土豆块中火炸至表面金黄、能用筷子扎透，捞出；再下茄子炸软，捞出。',
      '锅留底油，爆香蒜末，加入生抽、蚝油、白糖和半碗水煮开。',
      '倒入土豆、茄子和青椒，大火翻炒 1 分钟，让汤汁挂匀后收浓出锅。',
    ],
    tips: [
      '想让茄子少吸油，可以先撒盐腌 10 分钟挤干水分。',
      '不追求饭店口感的话，用空气炸锅 200°C 烤 15 分钟也行。',
    ],
  },
  {
    key: 'xianggu-huaji',
    name: '香菇滑鸡',
    aliases: ['香菇蒸鸡', '香菇焖鸡', '香菇滑鸡'],
    category: '荤菜',
    timeMin: 30,
    difficulty: '适中',
    summary: '蒸出来的鸡肉又滑又嫩，香菇吸饱了肉汁，鲜上加鲜。',
    ingredients: [
      { name: '鸡腿肉', amount: '400克' },
      { name: '干香菇', amount: '8朵' },
      { name: '生姜', amount: '3片' },
      { name: '小葱', amount: '1根' },
      { name: '生抽', amount: '1.5汤匙' },
      { name: '蚝油', amount: '1汤匙' },
      { name: '料酒', amount: '1汤匙' },
      { name: '淀粉', amount: '1汤匙' },
      { name: '白糖', amount: '半茶匙' },
      { name: '香油', amount: '1茶匙' },
      { name: '食用油', amount: '1汤匙' },
    ],
    steps: [
      '干香菇提前用温水泡发，挤干切片，泡香菇的水留下半碗。',
      '鸡腿肉切块，加入生抽、蚝油、料酒、白糖、淀粉和姜片抓匀，腌 15 分钟。',
      '把香菇和鸡肉拌匀，加入 3 汤匙香菇水和食用油，平铺在盘中。',
      '蒸锅水开后放入，大火蒸 15 分钟至鸡肉熟透，撒葱花即可。',
    ],
    tips: [
      '用泡香菇的水代替清水，鲜味更足。',
      '鸡肉平铺、不要堆太厚，受热才均匀。',
    ],
  },
  {
    key: 'fanqie-niunan',
    name: '番茄牛腩',
    aliases: ['西红柿炖牛腩', '番茄炖牛腩', '西红柿牛腩'],
    category: '荤菜',
    timeMin: 90,
    difficulty: '适中',
    summary: '牛腩炖得软烂入味，番茄的酸甜全都融进浓汤里。',
    ingredients: [
      { name: '牛腩', amount: '600克' },
      { name: '番茄', amount: '3个' },
      { name: '洋葱', amount: '半个' },
      { name: '生姜', amount: '4片' },
      { name: '番茄膏', amount: '1汤匙（可选）' },
      { name: '生抽', amount: '2汤匙' },
      { name: '料酒', amount: '1汤匙' },
      { name: '冰糖', amount: '5克' },
      { name: '盐', amount: '适量' },
      { name: '食用油', amount: '15毫升' },
      { name: '热水', amount: '适量' },
    ],
    steps: [
      '牛腩切块，冷水下锅加姜片和料酒焯水，捞出洗净。',
      '番茄 2 个切块，1 个切碎；洋葱切丁。',
      '锅中倒油，下洋葱和番茄碎炒软出汁，加入番茄膏炒匀，再放入牛腩、生抽和冰糖翻炒上色。',
      '加入热水没过牛腩，大火烧开后转小火炖 60 分钟。',
      '加入剩下的番茄块再炖 10 分钟，加盐调味，汤汁浓郁即可。',
    ],
    tips: [
      '番茄分两次放，一次提供浓汤底，一次保留果肉口感。',
      '牛腩要小火慢炖才软烂。',
    ],
  },
  {
    key: 'dan-chaofan',
    name: '蛋炒饭',
    aliases: ['黄金蛋炒饭', '家常蛋炒饭', '鸡蛋炒饭'],
    category: '主食',
    timeMin: 12,
    difficulty: '简单',
    summary: '一碗剩饭、两个鸡蛋，大火快炒就是最踏实的香。',
    ingredients: [
      { name: '隔夜米饭', amount: '350克' },
      { name: '鸡蛋', amount: '2个' },
      { name: '小葱', amount: '2根' },
      { name: '盐', amount: '3克' },
      { name: '白胡椒粉', amount: '少许' },
      { name: '食用油', amount: '20毫升' },
    ],
    steps: [
      '米饭提前打散，小葱切葱花，鸡蛋加少许盐打散。',
      '锅烧热倒油，倒入蛋液快速划散，还没完全凝固时倒入米饭。',
      '大火快速翻炒，让蛋液裹住米粒，炒到米饭干爽、粒粒分明。',
      '加入盐和白胡椒粉调味，撒葱花翻匀出锅。',
    ],
    tips: [
      '蛋液半凝固时下饭，能裹住每一粒米。',
      '隔夜饭提前打散，炒时更省力。',
    ],
  },
  {
    key: 'shousi-baocai',
    name: '手撕包菜',
    aliases: ['醋溜包菜', '手撕圆白菜', '炝炒包菜'],
    category: '素菜',
    timeMin: 12,
    difficulty: '简单',
    summary: '包菜清甜脆嫩，一点醋香和辣味就让整盘菜活了起来。',
    ingredients: [
      { name: '包菜', amount: '半颗（约500克）' },
      { name: '大蒜', amount: '3瓣' },
      { name: '干辣椒', amount: '4个' },
      { name: '生抽', amount: '1汤匙' },
      { name: '香醋', amount: '1汤匙' },
      { name: '盐', amount: '2克' },
      { name: '白糖', amount: '半茶匙' },
      { name: '食用油', amount: '20毫升' },
    ],
    steps: [
      '包菜用手撕成小片，去掉硬梗，洗净后充分沥干；大蒜切片，干辣椒剪段。',
      '锅烧热倒油，下蒜片和干辣椒小火炒香。',
      '转大火倒入包菜，快速翻炒 1–2 分钟至边缘微微透明。',
      '沿锅边淋入香醋，加入生抽、盐和白糖，翻炒均匀立刻出锅。',
    ],
    tips: [
      '包菜要沥干水，大火快炒才有锅气。',
      '醋沿锅边淋入，香气更足。',
    ],
  },
];

/** 首次启动时放入菜库的 12 道菜（全部来自内置菜谱）。 */
export const SEED_KEYS = [
  'fanqie-chaodan',
  'gongbao-jiding',
  'hongshao-rou',
  'qingzheng-luyu',
  'suanrong-xilanhua',
  'qingjiao-tudousi',
  'zicai-danhuatang',
  'donggua-paigutang',
  'congyou-banmian',
  'yangzhou-chaofan',
  'liangban-huanggua',
  'mapo-doufu',
];

const BY_KEY = new Map(BUILTIN_RECIPES.map((recipe) => [recipe.key, recipe]));

export function normalizeDishName(value) {
  return String(value ?? '')
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, '');
}

function lookupKey(value) {
  return normalizeDishName(value)
    .replace(/西红柿/g, '番茄')
    .replace(/西蓝花/g, '西兰花')
    .replace(/马铃薯|洋芋/g, '土豆')
    .replace(/圆白菜|卷心菜|莲花白/g, '包菜');
}

const LOOKUP_ENTRIES = [];
for (const recipe of BUILTIN_RECIPES) {
  for (const term of [recipe.name, ...(recipe.aliases ?? [])]) {
    LOOKUP_ENTRIES.push({ key: lookupKey(term), rawLength: normalizeDishName(term).length, recipeKey: recipe.key });
  }
}

/** 按菜名（含常见别名）查找内置菜谱；支持“妈妈牌番茄炒蛋”这类包含菜名的写法。 */
export function findBuiltinRecipe(name) {
  const key = lookupKey(name);
  if (!key) return null;

  let best = null;
  for (const entry of LOOKUP_ENTRIES) {
    if (entry.key === key) return BY_KEY.get(entry.recipeKey);
    if (entry.key.length >= 3 && key.length >= 3) {
      if (key.includes(entry.key) || entry.key.includes(key)) {
        const delta = Math.abs(entry.key.length - key.length);
        if (!best || delta < best.delta) best = { recipeKey: entry.recipeKey, delta };
      }
    }
  }
  return best ? BY_KEY.get(best.recipeKey) : null;
}

export function getBuiltinRecipe(key) {
  return BY_KEY.get(key) ?? null;
}

/** 去掉内置菜谱的管理字段，生成可存入菜品对象的 recipe。 */
export function recipeFromBuiltin(recipe) {
  return {
    summary: recipe.summary ?? '',
    timeMin: recipe.timeMin ?? null,
    difficulty: recipe.difficulty ?? '适中',
    ingredients: recipe.ingredients.map((item) => ({ ...item })),
    steps: [...recipe.steps],
    tips: [...(recipe.tips ?? [])],
    source: { type: 'builtin', name: '食单内置菜谱', url: '', fetchedAt: null },
  };
}

/** 返回本地查找结果（已附带 builtin source），找不到返回 null。 */
export function findLocalRecipe(name) {
  const recipe = findBuiltinRecipe(name);
  return recipe ? recipeFromBuiltin(recipe) : null;
}

export function listBuiltinNames() {
  return BUILTIN_RECIPES.map((recipe) => recipe.name);
}
