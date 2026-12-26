% Runs a learner's program and questions, and reports what happened as JSON for src/prolog/engine.ts.
% Loaded once into every fresh Prolog; the learner's own clauses go into the module `user`.
:- module(app, [app_load/2, app_ask/5]).
:- use_module(library(json)).
:- use_module(library(lists)).

:- dynamic noted/1.
:- multifile user:message_hook/3.

% Anything Prolog would print while loading (a syntax error, a variable used once) is kept instead.
user:message_hook(Term, Kind, _Lines) :-
    nb_current(app_noting, true),
    ( memberchk(Kind, [error, warning]) -> app:note(Kind, Term) ; true ).

note(Kind, Term) :-
    ( prolog_load_context(term_position, Pos0), Pos0 \== [] -> stream_position_data(line_count, Pos0, L0) ; L0 = 0 ),
    ( source_location(_, L1) -> true ; L1 = L0 ),
    describe(Term, Type, About, Line0),
    ( Line0 == none -> Line = L1 ; Line = Line0 ),
    text_of(Term, Text),
    assertz(noted(_{kind: Kind, type: Type, about: About, line: Line, text: Text})).

text_of(Term, Text) :-
    catch(( message_to_lines(Term, Lines),
            with_output_to(string(S), print_message_lines(current_output, '', Lines)),
            normalize_space(string(Text), S) ), _, fail), !.
text_of(Term, Text) :- term_string(Term, Text, [max_depth(8)]).

message_to_lines(Term, Lines) :- phrase(prolog:translate_message(Term), Lines), !.
message_to_lines(Term, Lines) :- '$messages':translate_message(Term, Lines, []).

% describe(+Message, -Type, -About, -Line)
describe(error(syntax_error(What), Where), syntax, About, Line) :- !,
    term_to_atom(What, About),
    ( where_line(Where, Line) -> true ; Line = none ).
describe(error(existence_error(procedure, PI0), _), unknown, About, none) :- !, plain(PI0, PI), pi_text(PI, About).
describe(error(permission_error(modify, static_procedure, PI0), _), builtin, About, none) :- !, plain(PI0, PI), pi_text(PI, About).
describe(error(permission_error(_, private_procedure, PI0), _), private, About, none) :- !, plain(PI0, PI), pi_text(PI, About).
describe(error(instantiation_error, _), unbound, '', none) :- !.
describe(error(type_error(evaluable, PI0), _), notnumber, About, none) :- !, plain(PI0, PI), pi_text(PI, About).
describe(error(type_error(Type, V), _), type, About, none) :- !, format(atom(About), '~w|~q', [Type, V]).
describe(error(evaluation_error(E), _), arithmetic, E, none) :- !.
describe(error(resource_error(R), _), memory, About, none) :- !, format(atom(About), '~w', [R]).
describe(error(E, _), other, About, none) :- !, format(atom(About), '~q', [E]).
describe(singletons(_, _, Vars), singleton, About, none) :- !, atomic_list_concat(Vars, ', ', About).
describe(singletons(_, Vars), singleton, About, none) :- !, atomic_list_concat(Vars, ', ', About).
describe(subsumes_chars(_, _), singleton, '', none) :- !.
describe(discontiguous(_, PI0, _), scattered, About, none) :- !, plain(PI0, PI), pi_text(PI, About).
describe(discontiguous(PI0, _), scattered, About, none) :- !, plain(PI0, PI), pi_text(PI, About).
describe(goal(failed(directive), G0), directive, About, none) :- !, plain(G0, G), format(atom(About), '~q', [G]).
describe(goal_failed(directive, G0), directive, About, none) :- !, plain(G0, G), format(atom(About), '~q', [G]).
describe(init_goal(failed, G0, _), directive, About, none) :- !, plain(G0, G), format(atom(About), '~q', [G]).
describe(_, other, '', none).

where_line(file(_, L, _, _), L).
where_line(file(_, L, _), L).
where_line(stream(_, L, _, _), L).

plain(_:T, P) :- !, plain(T, P).
plain(T, T).
pi_text(PI, Text) :- format(atom(Text), '~q', [PI]).

json(Dict, Text) :- with_output_to(string(Text), json_write_dict(current_output, Dict, [width(0)])).

% app_load(+Program, -Json): puts the program's clauses in place.
app_load(Program, Json) :-
    set_prolog_flag(stack_limit, 60 000 000),
    set_prolog_flag(user:unknown, error),
    retractall(noted(_)),
    nb_setval(app_noting, true),
    setup_call_cleanup(open_string(Program, In),
        catch(call_with_inference_limit(load_files(user:'/program.pl', [stream(In), silent(true)]), 20 000 000, R), E, (print_message(error, E), R = error)),
        close(In)),
    nb_setval(app_noting, false),
    ( R == inference_limit_exceeded -> Stopped = steps ; Stopped = none ),
    findall(N, noted(N), Notes),
    json(_{notes: Notes, stopped: Stopped}, Json).

% app_ask(+Question, +Max, +Steps, +Skip, -Json): up to Max answers after the first Skip, in the order found.
app_ask(Question, Max, Steps, Skip, Json) :-
    set_prolog_flag(stack_limit, 60 000 000),
    nb_setval(app_noting, false),
    catch(term_string(Goal, Question, [variable_names(Names), module(user)]), E, true),
    (   nonvar(E)
    ->  problem(E, P), json(_{answers: [], more: false, stopped: none, error: P}, Json)
    ;   run(Goal, Names, Max, Steps, Skip, Json)
    ).

run(Goal0, Names, Max, Steps, Skip, Json) :-
    Box = box([], 0, false),
    catch(( expand_goal(user:Goal0, Goal), call_with_inference_limit(collect(Goal, Names, Max, Skip, Box), Steps, R) ), E, true),
    arg(1, Box, Back), reverse(Back, Answers), arg(3, Box, More),
    ( nonvar(E) -> problem(E, P) ; P = null ),
    ( R == inference_limit_exceeded -> Stopped = steps ; Stopped = none ),
    ( line_position(user_output, 0) -> true ; nl(user_output) ),
    flush_output(user_output),
    json(_{answers: Answers, more: More, stopped: Stopped, error: P}, Json).

collect(Goal, Names, Max, Skip, Box) :-
    (   call(Goal),
        arg(2, Box, N), N1 is N + 1, nb_setarg(2, Box, N1),
        (   N1 =< Skip -> fail
        ;   N1 > Skip + Max -> nb_setarg(3, Box, true)
        ;   answer(Names, Text),
            arg(1, Box, Old), nb_setarg(1, Box, [Text|Old]),
            fail
        )
    ->  true
    ;   true
    ).

problem(E, _{type: Type, about: About, line: Line, text: Text}) :-
    describe(E, Type, About, Line0),
    ( Line0 == none -> Line = 0 ; Line = Line0 ),
    text_of(E, Text).

% One answer, written the way Prolog's own prompt does: X = a, Y = [1, 2].
answer(Names0, Text) :-
    exclude(hidden, Names0, Names),
    copy_term(Names, Copy, Goals0),
    name_free(Copy),
    maplist(strip, Goals0, Goals),
    shared(Copy-Goals),
    pairs(Copy, Parts1),
    findall(P, (member(G, Goals), shown(G, 999, P)), Parts2),
    append(Parts1, Parts2, Parts),
    ( Parts == [] -> Text = "true" ; atomics_to_string_list(Parts, Text) ).

atomics_to_string_list(Parts, Text) :- atomic_list_concat(Parts, ', ', A), atom_string(A, Text).

hidden(Name=_) :- sub_atom(Name, 0, 1, _, '_').
strip(_:G, S) :- !, strip(G, S).
strip(G, G).

% An unbound variable keeps the name the question gave it.
name_free([]).
name_free([Name=V|T]) :- ( var(V) -> V = '$VAR'(Name) ; true ), name_free(T).

pairs([], []).
pairs([Name=V|T], Parts) :-
    (   nonvar(V), V = '$VAR'(Other), atom(Other)
    ->  ( Other == Name -> Parts = Rest ; format(atom(P), '~w = ~w', [Other, Name]), Parts = [P|Rest] )
    ;   shown(V, 699, S), format(atom(P), '~w = ~w', [Name, S]), Parts = [P|Rest]
    ),
    pairs(T, Rest).

% Variables that appear once are written _, others _A, _B and so on.
shared(Term) :-
    ( acyclic_term(Term) -> term_singletons(Term, Once), maplist(=('$VAR'('_')), Once) ; true ),
    term_variables(Term, Vars), number_them(Vars, 0).
number_them([], _).
number_them(['$VAR'(Name)|T], N) :-
    Letter is 0'A + N mod 26, char_code(C, Letter), D is N // 26,
    ( D =:= 0 -> atomic_list_concat(['_', C], Name) ; atomic_list_concat(['_', C, D], Name) ),
    N1 is N + 1, number_them(T, N1).

shown(T, Priority, Text) :-
    ( acyclic_term(T) -> Depth = 0 ; Depth = 6 ), % a term that contains itself is cut short with ...
    with_output_to(atom(Text), write_term(T, [quoted(true), numbervars(true), portray(true), spacing(next_argument), priority(Priority), max_depth(Depth)])).
