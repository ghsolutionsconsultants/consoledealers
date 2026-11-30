self.__MIDDLEWARE_MATCHERS = [
  {
    "regexp": "^\\/consoledealers\\/dealer(?:\\/(_next\\/data\\/[^/]{1,}))?(?:\\/((?!_next\\/static|_next\\/image|brand\\/|icon|apple-icon|manifest.webmanifest|.*\\.(?:png|jpg|jpeg|webp|svg|ico)$).*))(\\.json|\\.rsc|\\.segments\\/.+\\.segment\\.rsc)?[\\/#\\?]?$",
    "originalSource": "/((?!_next/static|_next/image|brand/|icon|apple-icon|manifest.webmanifest|.*\\.(?:png|jpg|jpeg|webp|svg|ico)$).*)"
  }
];self.__MIDDLEWARE_MATCHERS_CB && self.__MIDDLEWARE_MATCHERS_CB()