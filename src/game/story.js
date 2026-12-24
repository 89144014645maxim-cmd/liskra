// Short dialog scenes. [speaker, mood, ru, en]
export const STORY = {
  intro: [
    ['owl', 'sad', 'Проснись, искорка… Великий Фонарь разбит. Мир выцветает.', 'Wake up, little spark… The Great Lantern is broken. The world is fading.'],
    ['fox', 'surprised', 'Ой! А ты кто? И почему у меня горит хвост?!', 'Oh! Who are you? And why is my tail on fire?!'],
    ['owl', 'happy', 'Я Фоня, смотритель. А ты — последняя искра Фонаря. Самая… пушистая.', 'I am Fonya, the keeper. You are the last spark of the Lantern. The… fluffiest one.'],
    ['fox', 'determined', 'Значит, соберём осколки! Покажи пальцем куда — и я полечу!', 'Then we will gather the shards! Show me where with your finger and I will fly!'],
  ],
  cap_in: [
    ['cap', 'angry', 'Кто топчет мою грибницу?! В темноте так хорошо растётся!', 'Who is stomping on my mycelium?! Things grow so well in the dark!'],
    ['fox', 'smug', 'Извини, шляпа. Мне нужен твой кусочек света.', 'Sorry, big hat. I need that piece of light you have.'],
  ],
  cap_out: [
    ['cap', 'dizzy', 'Ох… а при свете у меня, оказывается, красивые крапинки.', 'Oh… turns out my spots look lovely in the light.'],
    ['owl', 'happy', 'Первый осколок! Но впереди холод. Там кто-то очень ворчит.', 'The first shard! But it is cold ahead. Someone there is very grumpy.'],
  ],
  yeti_in: [
    ['yeti', 'angry', 'Опять гости! Опять шум! Я тут тысячу лет сплю!', 'Visitors again! Noise again! I have been napping for a thousand years!'],
    ['fox', 'happy', 'Тогда самое время для зарядки, дедушка!', 'Then it is high time for some exercise, grandpa!'],
  ],
  yeti_out: [
    ['yeti', 'sad', 'Я ворчал, потому что замёрз… Посиди со мной, тёплая.', 'I grumbled because I was cold… Sit with me a while, warm one.'],
    ['fox', 'happy', 'Обязательно. Но сначала — вернём всем солнце.', 'I will. But first, let us bring everyone the sun back.'],
  ],
  drake_in: [
    ['drake', 'smug', 'Мой свет! Моя коллекция! Мои блестяшки!', 'My light! My collection! My shinies!'],
    ['owl', 'surprised', 'Осторожно, Лискра: дракончик маленький только по характеру.', 'Careful, Liskra: only his manners are small.'],
  ],
  drake_out: [
    ['drake', 'sad', 'Без Фонаря мне было темно и страшно. Я копил свет про запас.', 'Without the Lantern it was dark and scary. I hoarded light just in case.'],
    ['fox', 'determined', 'Кто разбил Фонарь?', 'Who broke the Lantern?'],
    ['drake', 'sad', 'Мгла. Она в цитадели над грозой. И она… плакала.', 'The Gloom. It lives above the storm. And it… was crying.'],
  ],
  gloom_in: [
    ['gloom', 'angry', 'Свет светил всем, кроме меня. Я всегда оставалась за спиной.', 'The light shone on everyone but me. I was always left behind it.'],
    ['fox', 'surprised', 'Ты… тень Фонаря?', 'You are… the Lantern’s shadow?'],
    ['gloom', 'sad', 'Уходи. Или угасни вместе со всеми.', 'Leave. Or fade with everyone else.'],
    ['fox', 'determined', 'Ни за что. Я не уйду без тебя.', 'Never. I am not leaving without you.'],
  ],
  // Short scenes before certain levels (key: s<level index>).
  s2: [
    ['fox', 'happy', 'Фоня, а кто такая Заря? Грибы про неё поют.', 'Fonya, who is Zarya? The mushrooms sing about her.'],
    ['owl', 'surprised', 'Заря?.. Старая песенка. Не слушай грибы, они болтуны.', 'Zarya?.. An old song. Never mind mushrooms, they gossip.'],
    ['fox', 'smug', 'У тебя перья дыбом, Фоня.', 'Your feathers are standing up, Fonya.'],
    ['owl', 'sad', 'Это… от ветра.', 'It is… the wind.'],
  ],
  s7: [
    ['fox', 'surprised', 'На ленточке написано «Заре». Это та самая?', 'The ribbon says “Zarya”. Is that her?'],
    ['owl', 'sad', 'Она была до тебя. Хранила Фонарь. Очень хорошо хранила.', 'She came before you. She kept the Lantern. Kept it very well.'],
    ['fox', 'determined', '«Была»? Где она теперь?', '“Was”? Where is she now?'],
    ['owl', 'sad', '…Береги лапы. Тут скользко.', '…Watch your paws. It is slippery here.'],
  ],
  s10: [
    ['zarya', 'happy', 'Вот ты где. Как же ты выросла, искорка.', 'There you are. How you have grown, little spark.'],
    ['fox', 'surprised', 'Кто ты? Почему от твоего голоса так тепло?', 'Who are you? Why does your voice feel so warm?'],
    ['zarya', 'sad', 'Я только эхо. Меня хватит ненадолго. Позови, когда станет трудно, — я пробегу рядом.', 'I am only an echo. There is not much of me. Call when it gets hard, and I will run beside you.'],
    ['fox', 'sad', 'Подожди! …Исчезла.', 'Wait! …Gone.'],
    ['owl', 'sad', 'Теперь твой Дух Лиса — это она. А я… мне надо подумать.', 'Your Spirit Fox is her now. And I… I need to think.'],
  ],
  s13: [
    ['fox', 'determined', 'Фоня. Это твоё перо в петле от заслонки?', 'Fonya. Is that your feather caught in the hinge?'],
    ['owl', 'sad', 'Моё.', 'It is mine.'],
    ['fox', 'surprised', 'Ты закрыл Фонарь?!', 'You shut the Lantern?!'],
    ['owl', 'sad', 'Дойдём до цитадели. Там я расскажу всё. Она должна это слышать тоже.', 'Let us reach the citadel. I will tell everything there. She must hear it too.'],
  ],
  s15: [
    ['owl', 'sad', 'Островитяне боялись тени. Я закрыл заднее стекло — на одну ночь.', 'The islanders feared the shadow. I shut the back pane — for one night.'],
    ['owl', 'sad', 'Заря разбила Фонарь, чтобы впустить подругу. И сгорела. Всё из-за меня.', 'Zarya broke the Lantern to let her friend in. And burned away. All because of me.'],
    ['fox', 'angry', 'И ты молчал! Я звала тебя другом!', 'And you said nothing! I called you my friend!'],
    ['fox', 'sad', '…Пойдёшь со мной. Извиняться будешь ей в лицо.', '…You are coming with me. You will say sorry to her face.'],
  ],
  gloom_out: [
    ['gloom', 'surprised', 'Почему ты меня не гасишь?..', 'Why do you not put me out?..'],
    ['fox', 'happy', 'Потому что без тени свет плоский и скучный. Оставайся. Будешь нашей прохладой.', 'Because light without shadow is flat and dull. Stay. You can be our cool shade.'],
    ['owl', 'sad', 'Прости меня. Я испугался темноты и сделал её ещё темнее.', 'Forgive me. I was afraid of the dark, and made it darker.'],
    ['gloom', 'sad', 'Я сто ночей грела искру и думала: если она меня тоже прогонит — значит, так и надо.', 'I warmed a spark for a hundred nights and thought: if she drives me away too, then I deserve it.'],
    ['zarya', 'happy', 'Не прогнала. Моя девочка.', 'She did not. That is my girl.'],
    ['fox', 'sad', 'Мама?.. Останься. Пожалуйста.', 'Mama?.. Stay. Please.'],
    ['zarya', 'sad', 'Фонарю не хватает одного огонька. Моего. Я буду светить на тебя каждое утро.', 'The Lantern is missing one small light. Mine. I will shine on you every morning.'],
    ['fox', 'determined', 'Тогда я буду выбегать тебе навстречу. Каждое.', 'Then I will run out to meet you. Every one.'],
    ['owl', 'surprised', 'Постойте… там, за морем. Кто зажёг второй огонь?!', 'Wait… over there, across the sea. Who lit a second light?!'],
  ],
  // ---- the fifth island: the quiet shore -----------------------------------------------
  s20: [
    ['fox', 'surprised', 'Фоня, тот огонёк горит… точь-в-точь как мамин.', 'Fonya, that light burns… exactly like Mama’s.'],
    ['owl', 'sad', 'Совы не плавают. Совы страдают над водой.', 'Owls do not swim. Owls suffer above water.'],
    ['gloom', 'happy', 'Забирайтесь на спину. Тени не тонут.', 'Climb on my back. Shadows do not sink.'],
    ['fox', 'determined', 'Плывём! Кто бы там ни был — я хочу это увидеть.', 'Off we go! Whoever is there, I want to see.'],
  ],
  s22: [
    ['fox', 'sad', 'Фоня… какой у мамы был голос?', 'Fonya… what did Mama’s voice sound like?'],
    ['owl', 'surprised', 'Ты же сама говорила: тёплый.', 'You said it yourself: warm.'],
    ['fox', 'sad', 'Тёплый… как… Я не помню. Вчера помнила!', 'Warm… like… I cannot remember. Yesterday I could!'],
    ['owl', 'sad', 'Эти банки на берегу… Кто-то собирает воспоминания.', 'Those jars on the shore… Someone is collecting memories.'],
    ['fox', 'angry', 'Пусть вернёт! Это всё, что у меня от неё осталось.', 'They had better give it back! It is all I have left of her.'],
  ],
  s25: [
    ['owl', 'surprised', 'Беда! До праздника три дня, а все сладости с Конфетных островов пропали!', 'Trouble! Three days to the holiday, and every sweet on Candy Isle is gone!'],
    ['fox', 'determined', 'Без пряников праздник не праздник. Идём!', 'No gingerbread, no holiday. Let’s go!'],
    ['nib', 'surprised', 'А можно мне с вами? Я ещё ни разу не видел конфету.', 'May I come too? I have never seen a candy.'],
  ],
  frogking_in: [
    ['fox', 'angry', 'Это ты съел все сладости?!', 'Did you eat all the sweets?!'],
    ['owl', 'surprised', 'Судя по щекам и короне из пряника… да, это он.', 'Judging by those cheeks and the gingerbread crown… yes, he did.'],
  ],
  frogking_out: [
    ['fox', 'happy', 'Отдавай, что осталось, и приходи к нам на праздник.', 'Hand back what is left, and come to our party.'],
    ['owl', 'surprised', 'Смотрите… на севере гаснет небо!', 'Look… the sky is going dark in the north!'],
  ],
  s30: [
    ['zarya', 'happy', 'Искорка моя, без сияния праздничная ночь будет тёмной.', 'My little spark, without the lights the holiday night will be dark.'],
    ['fox', 'determined', 'Значит, вернём сияние.', 'Then we will bring the lights back.'],
  ],
  dreamer_in: [
    ['fox', 'surprised', 'Она спит прямо на сиянии!', 'She is sleeping right on top of the lights!'],
    ['owl', 'happy', 'Буди осторожно. Очень осторожно. Хотя… как получится.', 'Wake her gently. Very gently. Or… however it goes.'],
  ],
  dreamer_out: [
    ['fox', 'happy', 'С праздником, соня!', 'Happy holidays, sleepyhead!'],
    ['zarya', 'happy', 'Смотри, какое небо. Это всё ты.', 'Look at that sky. That was all you.'],
  ],
  s35: [
    ['owl', 'surprised', 'Часы на башне встали без одной минуты двенадцать!', 'The tower clock stopped one minute short of midnight!'],
    ['fox', 'surprised', 'Значит, праздник не наступит?', 'So the holiday will never come?'],
    ['zarya', 'happy', 'Искорка моя, загляни в мастерскую. Там что-то слишком громко щёлкает.', 'My little spark, look in the workshop. Something in there is clicking far too loudly.'],
  ],
  nutcracker_in: [
    ['fox', 'determined', 'Отдавай стрелки! Все ждут полночь!', 'Give back the clock hands! Everyone is waiting for midnight!'],
    ['owl', 'surprised', 'Осторожно, он щёлкает всё подряд. Даже мои очки.', 'Careful, he cracks everything he sees. Even my glasses.'],
  ],
  nutcracker_out: [
    ['nib', 'happy', 'Смотрите, стрелки пошли!', 'Look, the hands are moving!'],
    ['fox', 'happy', 'Двенадцать! С Новым годом, все!', 'Twelve! Happy New Year, everyone!'],
    ['zarya', 'happy', 'С Новым годом, моя искорка.', 'Happy New Year, my little spark.'],
  ],
  s40: [
    ['owl', 'surprised', 'Луна упала в лагуну! Видишь, как светится вода?', 'The moon has fallen into the lagoon! See how the water glows?'],
    ['fox', 'determined', 'Достанем. Только я не умею плавать.', 'We will fish it out. Only I cannot swim.'],
    ['zarya', 'happy', 'Здесь и не нужно, искорка. Это волшебная вода: в ней дышат.', 'No need here, little spark. This water is magic: you can breathe in it.'],
  ],
  kraken_in: [
    ['fox', 'determined', 'Отдавай луну!', 'Give back the moon!'],
    ['owl', 'surprised', 'У него восемь рук, и он ими всеми не хочет.', 'He has eight arms, and he says no with every one.'],
  ],
  kraken_out: [
    ['fox', 'happy', 'Луна вернулась на небо!', 'The moon is back in the sky!'],
    ['nib', 'happy', 'А можно осьминог будет с нами дружить?', 'May the octopus be our friend?'],
    ['owl', 'happy', 'Восемь объятий разом. Ох, перья мои.', 'Eight hugs at once. Oh, my feathers.'],
  ],
  nib_in: [
    ['nib', 'surprised', 'Гости?.. Нет-нет. Гости уходят. А банки остаются.', 'Guests?.. No, no. Guests leave. Jars stay.'],
    ['fox', 'angry', 'Ты украл мамин голос!', 'You stole my Mama’s voice!'],
    ['nib', 'sad', 'Я не крал. Я берёг. Он был самый тёплый… Меня никто так не звал.', 'I did not steal it. I kept it safe. It was the warmest… No one ever called me like that.'],
    ['fox', 'determined', 'Отдай. Или я разобью все банки до одной.', 'Give it back. Or I will break every single jar.'],
    ['nib', 'angry', 'Тогда забудь и это!', 'Then forget that too!'],
  ],
  nib_out: [
    ['nib', 'sad', 'Забирай последнюю. Всё равно никто не вспомнит, что я был.', 'Take the last one. No one will remember I was ever here.'],
    ['zarya', 'happy', '«Искорка моя. Не бойся темноты: в ней тебя тоже любят».', '“My little spark. Do not fear the dark: you are loved in there too.”'],
    ['fox', 'sad', '…Вот какой он был. Мамин голос.', '…That is how it sounded. Mama’s voice.'],
    ['owl', 'sad', 'Постой… а этот плакса?', 'Wait… what about the weepy one?'],
    ['fox', 'determined', 'Как тебя зовут?', 'What is your name?'],
    ['nib', 'sad', 'Никак. Меня ни разу не называли.', 'Nothing. No one has ever called me anything.'],
    ['fox', 'happy', 'Тогда ты — Тишка. Я запомню. Пошли домой.', 'Then you are Hush. I will remember. Come home.'],
    ['nib', 'surprised', 'Домой… это туда, где меня будут помнить?', 'Home… is that where someone will remember me?'],
    ['gloom', 'happy', 'Двигайся к огню, малыш. У нас всем хватает.', 'Come closer to the fire, little one. There is enough for everybody.'],
  ],
};
