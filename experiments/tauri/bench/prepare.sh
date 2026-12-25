#!/bin/zsh
set -e
HERE=${0:a:h}
ROOT=${HERE:h:h:h}
OUT=${LAB_DIR:?set LAB_DIR to a folder outside Documents, Desktop and Downloads}
SITE_MODULES=${SITE_MODULES:?set SITE_MODULES to an installed landing/node_modules}

mkdir -p $OUT/repo/src/lib
$HERE/../bundle.sh $OUT

if [[ ! -d $OUT/repo/landing ]]; then
  cp -Rc $ROOT/landing $OUT/repo/landing
  cp -Rc $SITE_MODULES $OUT/repo/landing/node_modules
  cp -Rc $ROOT/packages $OUT/repo/packages
  cp -Rc $ROOT/node_modules $OUT/repo/node_modules
  cp -Rc $ROOT/src/lib/content $OUT/repo/src/lib/content
  mkdir -p $OUT/repo/inspect
  cp -Rc $ROOT/inspect/src $OUT/repo/inspect/src
  cp -c $ROOT/package.json $ROOT/tsconfig.json $OUT/repo/
  python3 $HERE/mark-site.py $OUT/repo/landing/src/app.html
fi

rm -rf $OUT/bench $OUT/npx $OUT/desktop $OUT/electron-min
mkdir -p $OUT/npx $OUT/desktop
cp -R $HERE $OUT/bench
cp -R $HERE/../electron-min $OUT/electron-min
cp -Rc $ROOT/npx/dist $OUT/npx/dist
cp -Rc $ROOT/desktop/{dist,build,node_modules,package.json} $OUT/desktop/
[[ -d $OUT/repo/.git ]] || { print node_modules > $OUT/repo/.gitignore; git -C $OUT/repo init -q; }
